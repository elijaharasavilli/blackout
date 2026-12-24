"""Run every attack on every service in both cities, and write down what really happened.

The website has no server. It plays these recordings, so each failure and each rescue on the page came from a real run.
"""

from __future__ import annotations

import datetime as dt
import json
from concurrent.futures import ThreadPoolExecutor
from importlib.metadata import version
from pathlib import Path
from typing import Any

from .attacks import ATTACKS
from .engine import CITIES, Engine
from .services import SERVICES

DURING, AFTER = 4, 2  # calls while the attack is on, and after it has ended
WATCH = 3.0  # seconds until a call without an answer counts as waiting


def _series(e: Engine, city: str, attack: str | None, watch: float) -> dict[str, Any]:
    """All five services at the same time, under the same attack."""
    e.forget()
    if attack and city == "ruled":  # the evening has begun before the attack, so there is a last good plan
        for s in SERVICES:
            e.call(city, s, 0)

    def one(service: str) -> list[dict[str, Any]]:
        return [e.call(city, service, i, watch if city == "open" else None).to_dict() for i in range(DURING)]

    with ThreadPoolExecutor(len(SERVICES)) as pool:
        for s in SERVICES:
            e.attack(s, attack)
        during = dict(zip(SERVICES, pool.map(one, SERVICES), strict=True))
        for s in SERVICES:
            e.attack(s, None)
        after = {s: [e.call(city, s, DURING + i, watch if city == "open" else None).to_dict() for i in range(AFTER)]
                 for s in SERVICES} if attack else {s: [] for s in SERVICES}
    return {s: {"during": during[s], "after": after[s]} for s in SERVICES}


def record(e: Engine, watch: float = WATCH, say: Any = print) -> dict[str, Any]:
    runs: dict[str, Any] = {}
    for attack in [None, *ATTACKS]:
        runs[attack or "calm"] = {city: _series(e, city, attack, watch) for city in CITIES}
        say(line(attack, runs[attack or "calm"]))
    return {
        "made": dt.date.today().isoformat(),
        "models": [e.main.name, e.spare.name],
        "practice": e.practice is not None,
        "versions": {"chaosllm": version("chaosllm"), "pointsman": version("pointsman")},
        "services": {s.name: {"title": s.title, "job": s.job, "tool": s.tool, "params": s.params, "rounds": s.rounds}
                     for s in SERVICES.values()},
        "attacks": {a.name: {"title": a.title, "what": a.what} for a in ATTACKS.values()},
        "runs": runs,
    }


def held(series: dict[str, Any]) -> int:
    """How many of the five services kept working through the whole attack."""
    return sum(all(c["effect"] == "ok" for c in s["during"]) for s in series.values())


def line(attack: str | None, run: dict[str, Any]) -> str:
    title = ATTACKS[attack].title if attack else "No attack"
    return f"  {title:18}" + "".join(f"{name} {held(run[city])}/5      " for city, name in
                                     (("open", "open city"), ("guarded", "with Pointsman"), ("ruled", "and with a rule"))).rstrip()


def save(data: dict[str, Any], path: Path) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")
