"""A real AI model runs the city, without using up a free key.

The five services have 30 different questions. Each one is asked once, slowly, and the answer is kept in a file. After
that this little server gives the same real answer again, with the same delay, for every attack and every game.
"""

from __future__ import annotations

import json
import re
import sys
import threading
import time
from collections.abc import Callable
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from typing import Any

import httpx

from .agent import messages
from .services import SERVICES, Service, problem

TRIES = 6


class NoAnswer(Exception):
    """The real API does not work, with a reason a person can act on."""


def question(service: Service, facts: dict[str, Any], model: str) -> dict[str, Any]:
    return {"model": model, "messages": messages(service, facts), "tools": service.tools(), "tool_choice": "required"}


def _call(answer: dict[str, Any]) -> dict[str, Any]:
    return answer["choices"][0]["message"]["tool_calls"][0]["function"]


class RealAI:
    """`collect()` first, then use `url` like any other AI API. The key stays in here and is never written down."""

    def __init__(self, upstream: str, model: str, key: str, folder: Path, per_minute: float = 8, say: Callable[[str], None] | None = None):
        self.upstream, self.model, self._key, self.gap, self.say = upstream.rstrip("/"), model, key, 60 / per_minute, say or _line
        self.file = folder / (re.sub(r"[^\w.-]+", "_", model) + ".json")
        self.book: dict[str, dict[str, Any]] = json.loads(self.file.read_text(encoding="utf-8")) if self.file.is_file() else {}
        self._last = 0.0
        self._web = httpx.Client(timeout=60)  # one for all questions, so the measured seconds belong to the model
        ai = self

        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_: Any) -> None:
                pass

            def do_POST(self) -> None:  # noqa: N802
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                kept = ai.book.get(ai.name(body))
                if kept:
                    time.sleep(kept["seconds"])
                data = json.dumps(kept["answer"] if kept else {"error": {"message": "This question was never asked."}}).encode()
                self.send_response(200 if kept else 404)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/v1"
        threading.Thread(target=self.server.serve_forever, name="real-ai", daemon=True).start()

    @staticmethod
    def name(body: dict[str, Any]) -> str:
        return body["tools"][0]["function"]["name"] + " " + body["messages"][-1]["content"].split("\n")[0]

    @property
    def slowest(self) -> float:
        return max((k["seconds"] for k in self.book.values()), default=0.0)

    def collect(self) -> None:
        """Ask what was not asked before. Stopped in the middle? Start again, it goes on where it was."""
        todo = [(s, f) for s in SERVICES.values() for f in s.rounds if self.name(question(s, f, self.model)) not in self.book]
        if todo:
            self.say(f"{self.model}: {len(todo)} questions, about {max(1, round(len(todo) * self.gap / 60))} minutes")
        for i, (service, facts) in enumerate(todo, 1):
            body = question(service, facts, self.model)
            answer, seconds = self._ask(body)
            self.book[self.name(body)] = {"answer": answer, "seconds": round(seconds, 3)}
            self.file.parent.mkdir(parents=True, exist_ok=True)
            self.file.write_text(json.dumps(self.book, ensure_ascii=False, indent=1), encoding="utf-8")
            wrong = problem(service, facts, json.loads(_call(answer)["arguments"]))
            self.say(f"  {self.model} {i}/{len(todo)} {service.title} {facts['time']}: {_call(answer)['arguments']}"
                     f" ({seconds:.1f} s){'  WRONG: ' + wrong if wrong else ''}")

    def _ask(self, body: dict[str, Any]) -> tuple[dict[str, Any], float]:
        reason = ""
        for _ in range(TRIES):
            time.sleep(max(0.0, self._last + self.gap - time.monotonic()))
            self._last = began = time.monotonic()
            try:
                r = self._web.post(f"{self.upstream}/chat/completions", json=body,
                                   headers={"authorization": f"Bearer {self._key}"})
            except httpx.HTTPError as e:
                reason = f"no connection ({type(e).__name__})"
                continue
            seconds = time.monotonic() - began
            if r.status_code in (401, 403):
                raise NoAnswer(f"{self.model}: the API refused the key (error {r.status_code}). Check BLACKOUT_KEY.")
            if r.status_code == 404:
                raise NoAnswer(f"{self.model}: this API does not know the model. Check the name.")
            if r.status_code == 429:
                wait = _seconds(r.headers.get("retry-after"))
                if wait > 180:
                    raise NoAnswer(f"{self.model}: the free limit is used up for now. Try again in {wait / 60:.0f} minutes. "
                                   "What was answered is saved.")
                self.say(f"  {self.model}: too many calls, waiting {wait:.0f} s")
                time.sleep(wait)
                reason = "too many calls"
                continue
            try:
                answer = r.json()
                call = _call(answer)
                args = json.loads(call["arguments"])
                service = next(s for s in SERVICES.values() if s.tool == call["name"])
                if set(args) != set(service.params) or not all(type(v) is int for v in args.values()):
                    raise ValueError("other fields than asked for")
                return answer, seconds
            except (ValueError, KeyError, IndexError, TypeError, StopIteration):
                reason = f"error {r.status_code}: {r.text[:200]}" if r.status_code != 200 else "no usable tool call in the answer"
        raise NoAnswer(f"{self.model}: no good answer after {TRIES} tries. Last reason: {reason}")

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
        self._web.close()


def patience(models: list[RealAI]) -> float:
    """How long Pointsman waits for one answer. Two times the slowest real answer, and a second for a busy computer:
    then only an attack can look like silence. (1.5 times was too little: a healthy second model was once cut off.)"""
    return round(max(m.slowest for m in models) * 2 + 1, 1)


def _line(text: str) -> None:
    """One write for the whole line, because two models report at the same time."""
    sys.stdout.write(text + "\n")
    sys.stdout.flush()


def _seconds(text: str | None) -> float:
    try:
        return max(1.0, float(text or 20))
    except ValueError:
        return 20.0


def collect_all(models: list[RealAI]) -> None:
    """Ask all models at the same time: each has its own limit."""
    failed: list[Exception] = []

    def run(ai: RealAI) -> None:
        try:
            ai.collect()
        except Exception as e:  # noqa: BLE001 - shown to the person below
            failed.append(e)

    threads = [threading.Thread(target=run, args=(ai,), daemon=True) for ai in models]
    for t in threads:
        t.start()
    for t in threads:
        while t.is_alive():
            t.join(0.5)  # short, so that Ctrl+C works on Windows
    if failed:
        raise failed[0]
