"""The AI app that runs the cities.

`decide` is written the way most first versions are: it trusts the AI completely. The open city and the guarded city both
use it, only `base_url` is different. `decide_with_rule` is the same app after it learned one thing: check the plan.
"""

from __future__ import annotations

import json
from typing import Any

import httpx

from .services import Args, Facts, Service

SECURE = httpx.create_ssl_context()  # made once: on a slow laptop this takes most of a second


def messages(service: Service, facts: Facts) -> list[dict[str, str]]:
    return [{"role": "system", "content": service.job},
            {"role": "user", "content": json.dumps(facts) + f"\nCall {service.tool} with your decision."}]


def decide(service: Service, facts: Facts, base_url: str, key: str, model: str) -> Args:
    """Ask the AI, then do what it says."""
    tools = {service.tool: lambda **args: args}
    reply = httpx.post(f"{base_url}/chat/completions", timeout=None, trust_env=False, verify=SECURE,  # noqa: S113  no time limit on purpose: this is the unprotected app, it waits forever
                       headers={"authorization": f"Bearer {key}"},
                       json={"model": model, "messages": messages(service, facts), "tools": service.tools(),
                             "tool_choice": "required"})
    reply.raise_for_status()
    call: dict[str, Any] = reply.json()["choices"][0]["message"]["tool_calls"][0]["function"]
    return tools[call["name"]](**json.loads(call["arguments"]))


def decide_with_rule(service: Service, facts: Facts, base_url: str, key: str, model: str, last: Args | None,
                     note: list[str]) -> Args:
    """Ask the AI, but obey only a plan that keeps the rule. A gateway can't do this: it does not know the city.

    A plan that breaks the rule is refused and a second model is asked. If nobody has a good plan, the city stays on the
    last good one. That buys time, but the evening goes on and an old plan gets worse every hour.
    """
    failed: Exception | None = None
    for route, who in ((model, "plan"), (f"{model}-second", "second opinion")):
        try:
            plan = decide(service, facts, base_url, key, route)
        except Exception as e:  # noqa: BLE001 - no plan from here, so go on to the next step
            failed = e
            note.append(f"No {who}.")
            continue
        wrong = service.harm(facts, plan)
        if not wrong:
            note.append(f"The {who} keeps the rule: {json.dumps(plan)}")
            return plan
        note.append(f"The rule refused the {who} {json.dumps(plan)}.")
    if last is None:
        raise failed or ValueError("no plan keeps the rule")
    note.append(f"Nobody has a good plan, so the last good one stays: {json.dumps(last)}")
    return last
