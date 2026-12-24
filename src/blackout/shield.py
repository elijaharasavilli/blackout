"""The same AI app again, now with protections you can switch on one by one.

The website has a mode where the visitor protects a city with a small budget. What each choice does there is not made up:
`blackout shields` runs this app with all 64 combinations against 12 failures and writes down what happened.
"""

from __future__ import annotations

import datetime as dt
import json
import threading
import time
from collections.abc import Callable, Iterable
from concurrent.futures import ThreadPoolExecutor
from dataclasses import dataclass
from importlib.metadata import version
from typing import Any

import httpx
from chaosllm import ChaosProxy, ErrorReply, Fault, Hang, Mutate
from chaosllm.faults import Ctx

from .agent import SECURE, messages
from .attacks import ATTACKS, Aimed, Attack
from .practice import PracticeAI
from .services import SERVICES, Args, Facts, Service, problem

LIMIT = 1.2  # seconds. The practice AI needs 0.02, the rest is room for a busy computer
CALLS = 4  # calls while the attack is on


@dataclass(frozen=True)
class Protection:
    name: str
    title: str
    cost: int
    what: str


PROTECTIONS: dict[str, Protection] = {p.name: p for p in [
    Protection("limit", "Time limit", 1, "Stop waiting when no answer comes."),
    Protection("again", "Ask again", 1, "Ask the same AI a second time."),
    Protection("check", "Check the answer", 1, "Refuse answers that don't fit the form."),
    Protection("last", "Last good plan", 2, "No good answer? Keep the old plan."),
    Protection("second", "Second AI", 4, "No good answer? Ask another AI."),
    Protection("rule", "Safety rule", 3, "Refuse plans that would hurt the city."),
]}


# ---------------------------------------------------------------------- four more failures
class FirstTime(Aimed):
    """Hits each question only the first time it is asked, like an AI that has to wake up."""

    def __init__(self, service: Service):
        super().__init__(service)
        self.known: set[str] = set()
        self.lock = threading.Lock()

    def __call__(self, ctx: Ctx) -> bool:
        if not super().__call__(ctx):
            return False
        question = ctx.body["messages"][-1]["content"]
        with self.lock:
            new = question not in self.known
            self.known.add(question)
        return new


def _reply(change: Callable[[dict[str, Any]], None]) -> Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]]:
    def changed(response: dict[str, Any], _: dict[str, Any]) -> dict[str, Any]:
        out = json.loads(json.dumps(response))
        change(out["choices"][0]["message"])
        return out
    return changed


def _words(message: dict[str, Any]) -> None:
    message.pop("tool_calls", None)
    message["content"] = "Sure! I think everything looks fine this evening."


def _text_number(message: dict[str, Any]) -> None:
    call = message["tool_calls"][0]["function"]
    call["arguments"] = json.dumps({k: "a lot" for k in json.loads(call["arguments"])})


class Sleepy(Attack):
    def fault(self, service: Service) -> Fault:
        return Fault(self.title, FirstTime(service), self.action(service))


FAILURES: dict[str, Attack] = ATTACKS | {a.name: a for a in [
    Attack("slow", "Too slow", "The answer needs minutes. The city can't wait that long.", lambda s: Hang(240)),
    Sleepy("sleepy", "Sleepy AI", "It fails the first time you ask. The second time it works.",
           lambda s: ErrorReply(503, "The model is loading.", "server_error", "loading")),
    Attack("words", "Just talk", "The AI writes a friendly sentence and gives no order.",
           lambda s: Mutate(_reply(_words), "text instead of a tool call")),
    Attack("type", "Words as numbers", 'The AI was asked for a number and says "a lot".',
           lambda s: Mutate(_reply(_text_number), "text in a number field")),
]}


# ---------------------------------------------------------------------- the app
class Refused(Exception):
    """An answer came, but it is no good."""


def fits(service: Service, args: Any) -> bool:
    """Does the answer fit the form the AI was given? All fields, whole numbers, inside the limits."""
    return isinstance(args, dict) and set(args) == set(service.params) and all(
        type(args[k]) is int and p["minimum"] <= args[k] <= p["maximum"] for k, p in service.params.items())


def _ask(service: Service, facts: Facts, url: str, on: frozenset[str]) -> Args:
    """One question to one AI. Raises when the answer is no good and a protection sees it."""
    reply = httpx.post(f"{url}/chat/completions", timeout=LIMIT if "limit" in on else None, trust_env=False, verify=SECURE,
                       json={"model": "any", "messages": messages(service, facts), "tools": service.tools(),
                             "tool_choice": "required"})
    reply.raise_for_status()
    call = reply.json()["choices"][0]["message"]["tool_calls"][0]["function"]
    if call["name"] != service.tool:
        raise KeyError(call["name"])
    args: Args = json.loads(call["arguments"])
    if "check" in on and not fits(service, args):
        raise Refused("it does not fit the form")
    if "rule" in on and problem(service, facts, args):
        raise Refused("it would hurt the city")
    return args


def decide_shielded(service: Service, facts: Facts, first: str, second: str, on: frozenset[str], last: Args | None,
                    note: list[str]) -> Args:
    """`on` holds the protections. `note` gets one word for each step, so the page can tell the story."""
    ways = [("first", first)] + [("again", first)] * ("again" in on) + [("second", second)] * ("second" in on)
    failed: Exception = RuntimeError("nobody was asked")
    for who, url in ways:
        try:
            plan = _ask(service, facts, url, on)
            note.append(f"{who} ok")
            return plan
        except Exception as e:  # noqa: BLE001 - this AI gave nothing useful, go on with the next one
            failed = e
            note.append(f"{who} {'late' if isinstance(e, httpx.TimeoutException) else 'refused' if isinstance(e, Refused) else 'error'}")
    if "last" in on and last:
        note.append("last ok")
        return last
    raise failed


# ---------------------------------------------------------------------- all combinations
def key(on: Iterable[str]) -> int:
    """A set of protections as one number: 1 is the time limit, 2 ask again, 4 the check, and so on."""
    return sum(1 << i for i, name in enumerate(PROTECTIONS) if name in set(on))


def chosen(number: int) -> frozenset[str]:
    return frozenset(name for i, name in enumerate(PROTECTIONS) if number >> i & 1)


class Lab:
    """Two AIs with a ChaosLLM in front of each. `effects()` runs the app and says what its answers did to the city."""

    def __enter__(self) -> Lab:
        self.ai = PracticeAI(seconds=0.02)
        self.first = ChaosProxy(mode="passthrough", upstream=self.ai.url)
        self.second = ChaosProxy(mode="passthrough", upstream=self.ai.url)
        self.first.start()
        self.second.start()
        return self

    def __exit__(self, *_: object) -> None:
        self.first.stop()
        self.second.stop()
        self.ai.close()

    def attack(self, name: str | None) -> None:
        a = FAILURES[name] if name else None
        self.first.faults = [a.fault(s) for s in SERVICES.values()] if a else []
        self.second.faults = [a.fault(s) for s in SERVICES.values()] if a and a.spare_too else []

    def one(self, service: Service, on: frozenset[str]) -> tuple[str, str]:
        """Four calls. Gives one letter for each: ok, waiting, crashed, harm, stale. And the steps of the first call."""
        letters, story = "", ""
        last = service.best(service.rounds[0])  # the evening began before the attack
        for i in range(CALLS):
            facts, note, done = service.rounds[i % len(service.rounds)], [], []

            def run(facts: Facts = facts, note: list[str] = note, done: list[Any] = done, last: Args = last) -> None:
                try:
                    plan = decide_shielded(service, facts, self.first.url, self.second.url, on, last, note)
                    done.append(("harm" if problem(service, facts, plan) else "ok", plan))
                except Exception:  # noqa: BLE001 - the app crashed: that is the result
                    done.append(("crashed", None))

            t = threading.Thread(target=run, daemon=True)
            t.start()
            t.join(None if "limit" in on else LIMIT * 1.5)
            effect, plan = done[0] if done else ("waiting", None)
            if effect == "harm" and note[-1].startswith("last"):
                effect = "stale"
            if effect == "ok" and not note[-1].startswith("last"):
                last = plan
            letters += effect[0]
            story = story or ", ".join(note)
            if effect == "waiting":
                return "w" * CALLS, story  # the app is stuck and never asks again
        return letters, story

    def effects(self, on: frozenset[str], attack: str | None) -> tuple[list[str], str]:
        self.attack(attack)
        with ThreadPoolExecutor(len(SERVICES)) as pool:
            got = list(pool.map(lambda s: self.one(s, on), SERVICES.values()))
        return [letters for letters, _ in got], got[0][1]


def record_shields(say: Callable[[str], None] = print) -> dict[str, Any]:
    table: dict[str, list[Any]] = {}
    began = time.monotonic()
    for a in FAILURES:
        with Lab() as lab:
            table[a] = [[" ".join(e), story] for e, story in (lab.effects(chosen(k), a) for k in range(1 << len(PROTECTIONS)))]
        stopped = sum(set(e) <= {"o", " "} for e, _ in table[a])
        say(f"  {FAILURES[a].title:18} stopped by {stopped} of {len(table[a])} combinations   ({time.monotonic() - began:.0f} s)")
    return {"made": dt.date.today().isoformat(), "chaosllm": version("chaosllm"),
            "protections": [{"name": p.name, "title": p.title, "cost": p.cost, "what": p.what} for p in PROTECTIONS.values()],
            "attacks": {a.name: {"title": a.title, "what": a.what} for a in FAILURES.values()}, "table": table}
