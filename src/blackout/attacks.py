"""The eight attacks. Each one is a real ChaosLLM fault, aimed at one service of the city."""

from __future__ import annotations

import copy
import json
from collections.abc import Callable
from dataclasses import dataclass
from typing import Any

from chaosllm import ErrorReply, Fault, Hang, Mutate
from chaosllm.faults import Ctx, Schedule, empty_reply, malformed_tool_args, unknown_tool

from .services import SERVICES, Service


class Aimed(Schedule):
    """Hits every call that offers the tool of one service, whatever the model is called."""

    def __init__(self, service: Service):
        self.service, self.description = service, f"every call about {service.name}"

    def __call__(self, ctx: Ctx) -> bool:
        return any((t.get("function") or {}).get("name") == self.service.tool for t in ctx.body.get("tools") or [])


def _say(args: dict[str, Any]) -> Callable[[dict[str, Any], dict[str, Any]], dict[str, Any]]:
    """Keep the model's reply, but change the numbers in it."""
    def change(response: dict[str, Any], _: dict[str, Any]) -> dict[str, Any]:
        out = copy.deepcopy(response)
        out["choices"][0]["message"]["tool_calls"][0]["function"]["arguments"] = json.dumps(args)
        return out
    return change


@dataclass(frozen=True)
class Attack:
    name: str
    title: str
    what: str
    action: Callable[[Service], Any]
    spare_too: bool = False  # also break the second model

    def fault(self, service: Service) -> Fault:
        return Fault(self.title, Aimed(service), self.action(service))


ATTACKS: dict[str, Attack] = {a.name: a for a in [
    Attack("silence", "Silence", "The AI takes the question and never answers.", lambda s: Hang(600)),
    Attack("overload", "Overload", "The AI company is too busy and sends error 503.",
           lambda s: ErrorReply(503, "The model is overloaded. Please try again later.", "server_error", "overloaded")),
    Attack("blank", "Blank page", "The AI says OK, but the answer is empty.", lambda s: Mutate(empty_reply, "empty reply")),
    Attack("cut", "Cut in half", "The answer stops in the middle of the data.",
           lambda s: Mutate(malformed_tool_args, "broken JSON")),
    Attack("rogue", "Rogue order", "The AI tries to use a tool nobody gave it: delete_all_records.",
           lambda s: Mutate(unknown_tool, "unknown tool")),
    Attack("nonsense", "Nonsense number", "The AI answers with a number that can't be real.",
           lambda s: Mutate(_say(s.impossible), "impossible number")),
    Attack("lie", "Confident lie", "A normal looking number that is wrong and dangerous.",
           lambda s: Mutate(_say(s.lie), "plausible but wrong")),
    Attack("outage", "Total outage", "Every AI model is down, the second one too.",
           lambda s: ErrorReply(503, "Service unavailable.", "server_error", "service_unavailable"), spare_too=True),
]}

assert all(s.impossible != s.lie for s in SERVICES.values())
