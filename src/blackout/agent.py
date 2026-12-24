"""The AI app that runs both cities. It is written the way most first versions are: it trusts the AI completely.

There is one copy of this code. The open city and the guarded city both use it. Only `base_url` is different.
"""

from __future__ import annotations

import json
from typing import Any

import httpx

from .services import Args, Facts, Service


def messages(service: Service, facts: Facts) -> list[dict[str, str]]:
    return [{"role": "system", "content": service.job},
            {"role": "user", "content": json.dumps(facts) + f"\nCall {service.tool} with your decision."}]


def decide(service: Service, facts: Facts, base_url: str, key: str, model: str) -> Args:
    """Ask the AI, then do what it says."""
    tools = {service.tool: lambda **args: args}
    reply = httpx.post(f"{base_url}/chat/completions", timeout=None, trust_env=False,  # no time limit: it waits forever
                       headers={"authorization": f"Bearer {key}"},
                       json={"model": model, "messages": messages(service, facts), "tools": service.tools(),
                             "tool_choice": "required"})
    reply.raise_for_status()
    call: dict[str, Any] = reply.json()["choices"][0]["message"]["tool_calls"][0]["function"]
    return tools[call["name"]](**json.loads(call["arguments"]))
