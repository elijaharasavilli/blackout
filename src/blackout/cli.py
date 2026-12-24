"""blackout play | test | record | shields"""

from __future__ import annotations

import argparse
import os
import sys
import threading
import webbrowser
from pathlib import Path

import uvicorn

from . import __version__
from .engine import Engine, Model
from .live import create_app, web_folder
from .real import NoAnswer, RealAI, collect_all, patience
from .record import record, save
from .shield import record_shields

ANSWERS = Path("answers")  # the answers of real models, one file for each. No keys inside.


def _args(argv: list[str] | None) -> argparse.Namespace:
    p = argparse.ArgumentParser(prog="blackout", description="A city run by AI, with and without protection.")
    p.add_argument("--version", action="version", version=f"blackout {__version__}")
    sub = p.add_subparsers(dest="command", required=True)
    play = sub.add_parser("play", help="open the city and run every call live on this computer")
    play.add_argument("--port", type=int, default=8600)
    play.add_argument("--no-browser", action="store_true")
    test = sub.add_parser("test", help="run all attacks and print which services survived")
    rec = sub.add_parser("record", help="run all attacks and save them for the website")
    rec.add_argument("-o", "--output", type=Path, default=None)
    sub.add_parser("shields", help="run all 64 combinations of protections against 12 failures, for the website")
    for s in (play, test, rec):
        s.add_argument("--upstream", help="a real AI API in the OpenAI format, like https://api.groq.com/openai/v1")
        s.add_argument("--model", help="the model that runs the city")
        s.add_argument("--spare-upstream", help="the second AI API (default: the same one)")
        s.add_argument("--spare-model", help="the second model Pointsman may switch to")
        s.add_argument("--per-minute", type=float, default=8, help="calls each minute to a real API (free Groq allows about 10)")
        s.add_argument("--patience", type=float, default=None, help="seconds Pointsman waits before it switches")
    a = p.parse_args(argv)
    if a.command == "shields":
        return a
    if bool(a.upstream) != bool(a.model):
        p.error("--upstream and --model belong together")
    if a.upstream and not a.spare_model:
        p.error("--spare-model is missing: Pointsman needs a second model to switch to")
    return a


def _engine(a: argparse.Namespace) -> Engine:
    """Keys come from the environment, so they never land in the shell history: BLACKOUT_KEY, BLACKOUT_SPARE_KEY."""
    if not a.upstream:
        return Engine(patience=a.patience or 1.5)
    key = os.environ.get("BLACKOUT_KEY", "").strip()
    if not key:
        sys.exit("Set BLACKOUT_KEY to your API key first.")
    if a.model == a.spare_model:
        sys.exit("--model and --spare-model must be two different models.")
    models = [RealAI(a.upstream, a.model, key, ANSWERS, a.per_minute),
              RealAI(a.spare_upstream or a.upstream, a.spare_model, os.environ.get("BLACKOUT_SPARE_KEY", "").strip() or key,
                     ANSWERS, a.per_minute)]
    try:
        collect_all(models)
    except NoAnswer as e:
        sys.exit(str(e))
    return Engine(Model(models[0].url, a.model), Model(models[1].url, a.spare_model), a.patience or patience(models))


def main(argv: list[str] | None = None) -> int:
    a = _args(argv)
    if a.command == "shields":
        out = web_folder() / "data" / "shields.json"
        save(record_shields(), out)
        print(f"Saved to {out}")
        return 0
    with _engine(a) as engine:
        if a.command == "play":
            url = f"http://127.0.0.1:{a.port}/"
            print(f"The city is open at {url}  (Ctrl+C to stop)")
            if not a.no_browser:
                threading.Timer(1.2, webbrowser.open, [url]).start()
            uvicorn.run(create_app(engine), host="127.0.0.1", port=a.port, log_level="warning")
            return 0
        print(f"Services that kept working ({engine.main.name}, second model {engine.spare.name}):")
        data = record(engine, watch=max(3.0, engine.patience * 2))
        if a.command == "record":
            out = a.output or web_folder() / "data" / "runs.json"
            save(data, out)
            print(f"Saved to {out}")
    return 0
