r"""Both cities, running for real on this computer.

    open city     app ------------------> ChaosLLM ---> AI
    guarded city  app ---> Pointsman ---> ChaosLLM ---> AI
                                    \---> second AI (its own ChaosLLM, so it can be broken too)
    ruled city    like the guarded city, and the app checks each plan with one rule of its own
"""

from __future__ import annotations

import json
import queue
import socket
import tempfile
import threading
import time
from dataclasses import asdict, dataclass, field
from pathlib import Path
from typing import Any

import httpx
import uvicorn
from chaosllm import ChaosProxy
from pointsman.app import Gateway, create_app
from pointsman.config import parse

from .agent import decide, decide_with_rule
from .attacks import ATTACKS
from .practice import PracticeAI
from .services import SERVICES, Args, problem

CITIES = ("open", "guarded", "ruled")
TEAM_KEY = "pm-blackout-this-computer-only"

GATEWAY = """
providers:
{providers}
routes:
{routes}
teams:
  city: {{key: "{team}"}}
settings: {{attempt_timeout: {patience}, total_timeout: {total}, max_attempts: 4, max_wait: 0.5, database: "{folder}/p.db"}}
"""


@dataclass
class Outcome:
    """What one call did to the city."""

    city: str  # open | guarded | ruled
    service: str
    round: int
    attack: str | None
    effect: str  # ok | waiting | crashed | harm | stale (an old plan that is not enough any more)
    detail: str
    seconds: float
    decision: Args | None = None
    said: str = ""  # what came back from the AI that was attacked, as text
    attempts: list[dict[str, Any]] = field(default_factory=list)  # Pointsman's journey
    checks: list[str] = field(default_factory=list)  # what the rule of the app decided

    def to_dict(self) -> dict[str, Any]:
        return asdict(self)


@dataclass
class Model:
    url: str
    name: str
    key: str = "x"


class _Listening(ChaosProxy):
    """ChaosLLM as it is, and it also keeps the last text it sent for each tool, so the page can show it."""

    def __init__(self, *a: Any, **k: Any):
        super().__init__(*a, **k)
        self.last: dict[str, str] = {}

    def _keep(self, body: dict[str, Any], text: str) -> None:
        tools = body.get("tools") or [{}]
        self.last[(tools[0].get("function") or {}).get("name", "")] = text

    def plan(self, ctx: Any) -> tuple[float, Any, list[str]]:
        delay, action, labels = super().plan(ctx)
        kind = type(action).__name__
        if kind == "ErrorReply":
            self._keep(ctx.body, f"HTTP {action.status}\n" + json.dumps(action.body(), indent=1))
        elif kind == "Hang":
            self._keep(ctx.body, "")
        elif kind == "Mutate":
            fn = action.fn

            def told(response: dict[str, Any], request: dict[str, Any]) -> dict[str, Any]:
                out = fn(response, request)
                self._keep(ctx.body, "HTTP 200\n" + json.dumps(out["choices"][0]["message"], indent=1))
                return out
            action = type(action)(told, action.label)
        return delay, action, labels


def _free_port() -> int:
    with socket.socket() as s:
        s.bind(("127.0.0.1", 0))
        return s.getsockname()[1]


class Engine:
    """`with Engine() as e:` then e.attack("power", "silence") and e.call("open", "power", 0)."""

    def __init__(self, main: Model | None = None, spare: Model | None = None, patience: float = 1.5):
        self.practice = None if main and spare else PracticeAI()
        url = self.practice.url if self.practice else ""
        self.main, self.spare = main or Model(url, "practice-ai"), spare or Model(url, "practice-ai-2")
        self.patience = patience
        self.total = max(6.0, patience * 4)
        self.attacks: dict[str, str] = {}
        self.good: dict[str, Args] = {}  # the last good plan of each service in the ruled city
        self._folder = tempfile.TemporaryDirectory(prefix="blackout-", ignore_cleanup_errors=True)
        self.first = _Listening(mode="passthrough", upstream=self.main.url)
        self.second = _Listening(mode="passthrough", upstream=self.spare.url)

    def __enter__(self) -> Engine:
        self.first.start()
        self.second.start()
        # Every service has its own account at both AI companies, so trouble in one does not close the others
        providers = "\n".join(f'  {n}-{s}: {{base_url: "{p.url}", api_key: "{m.key}"}}' for s in SERVICES
                              for n, p, m in (("main", self.first, self.main), ("spare", self.second, self.spare)))
        routes = "\n".join(f'  {s}: ["main-{s}/{self.main.name}", "spare-{s}/{self.spare.name}"]\n'
                           f'  {s}-second: ["spare-{s}/{self.spare.name}"]' for s in SERVICES)
        port = _free_port()
        self.config = GATEWAY.format(providers=providers, routes=routes, team=TEAM_KEY, patience=self.patience,
                                     total=self.total, folder=Path(self._folder.name).as_posix())
        self.gateway = Gateway(parse(self.config))
        self.server = uvicorn.Server(uvicorn.Config(create_app(self.gateway), host="127.0.0.1", port=port, log_level="error"))
        threading.Thread(target=self.server.run, name="pointsman", daemon=True).start()
        self.guarded_url = f"http://127.0.0.1:{port}/v1"
        for _ in range(200):
            try:
                httpx.get(f"http://127.0.0.1:{port}/health", timeout=1, trust_env=False)
                return self
            except httpx.HTTPError:
                time.sleep(0.05)
        raise RuntimeError("Pointsman did not start")

    def __exit__(self, *_: object) -> None:
        self.server.should_exit = True
        self.first.stop()
        self.second.stop()
        if self.practice:
            self.practice.close()
        time.sleep(0.2)
        self._folder.cleanup()

    # ------------------------------------------------------------------ attacks
    def attack(self, service: str, name: str | None) -> None:
        """Start an attack on one service, or end it with None."""
        if service not in SERVICES or name is not None and name not in ATTACKS:
            raise ValueError(f"unknown service or attack: {service}, {name}")
        self.attacks.pop(service, None)
        if name:
            self.attacks[service] = name
        self.first.faults = [ATTACKS[a].fault(SERVICES[s]) for s, a in self.attacks.items()]
        self.second.faults = [ATTACKS[a].fault(SERVICES[s]) for s, a in self.attacks.items() if ATTACKS[a].spare_too]

    def forget(self) -> None:
        """A new day: no attacks, and Pointsman trusts every model again."""
        self.attacks.clear()
        self.good.clear()
        self.first.faults, self.second.faults = [], []
        self.gateway.signals._all.clear()

    # ------------------------------------------------------------------ one call
    def call(self, city: str, service: str, round_: int, stop_watching: float | None = None) -> Outcome:
        """The app asks its AI once. `stop_watching`: after this long we call it waiting. The app itself would go on."""
        s = SERVICES[service]
        facts = s.rounds[round_ % len(s.rounds)]
        base, key, model = ((self.first.url, self.main.key, self.main.name) if city == "open"
                            else (self.guarded_url, TEAM_KEY, service))
        done: queue.Queue[tuple[str, Any]] = queue.Queue()
        self.first.last.pop(s.tool, None)

        note: list[str] = []
        last = self.good.get(service)

        def run() -> None:
            try:
                args = (decide_with_rule(s, facts, base, key, model, last, note) if city == "ruled"
                        else decide(s, facts, base, key, model))
                done.put(("args", (args, problem(s, facts, args))))  # a wrong type or a missing number crashes the app here
            except Exception as e:  # noqa: BLE001 - the app crashed: that is the result
                done.put(("error", f"{type(e).__name__}: {e}".split("\n")[0]))

        began = time.monotonic()
        threading.Thread(target=run, daemon=True).start()
        out = Outcome(city, service, round_, self.attacks.get(service), "ok", "", 0.0)
        try:
            kind, value = done.get(timeout=stop_watching or self.total * 2 + 4)
        except queue.Empty:
            out.effect, out.detail = "waiting", "The app is still waiting for an answer. It has no time limit."
        else:
            if kind == "error":
                out.effect, out.detail = "crashed", value
            else:
                out.decision, out.detail = value
                out.effect = "harm" if out.detail else "ok"
        out.seconds = round(time.monotonic() - began, 2)
        out.said = self.first.last.get(s.tool, "")
        if city != "open":
            out.attempts = self._journey(service)
        if city == "ruled":
            self._remember(out, note)
        return out

    def _remember(self, out: Outcome, note: list[str]) -> None:
        out.checks = note
        if len(note) > 1:
            out.attempts += self._journey(f"{out.service}-second")
        if out.effect == "harm" and note and note[-1].startswith("Nobody"):
            out.effect = "stale"
        if out.effect == "ok" and out.decision:
            self.good[out.service] = out.decision

    def _journey(self, service: str) -> list[dict[str, Any]]:
        """What Pointsman wrote down about the newest call of this service."""
        return next((list(c.attempts) for c in self.gateway.register.recent if c.route == service), [])
