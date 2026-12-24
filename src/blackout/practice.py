"""The practice AI: a small server that answers in the OpenAI format. No key, no cost, the same answer every time.

It reads the question like a real model would get it, and always gives a good answer. That is on purpose: whatever goes
wrong in the city was done by the attack and not by the model. Use your own model with `blackout record --upstream`.
"""

from __future__ import annotations

import json
import threading
import time
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from typing import Any

from .services import SERVICES


def answer(body: dict[str, Any]) -> dict[str, Any]:
    wanted = body["tools"][0]["function"]["name"]
    service = next(s for s in SERVICES.values() if s.tool == wanted)
    facts = json.JSONDecoder().raw_decode(body["messages"][-1]["content"])[0]
    call = {"id": "call_1", "type": "function", "function": {"name": wanted, "arguments": json.dumps(service.best(facts))}}
    return {"id": "practice", "object": "chat.completion", "created": 0, "model": body.get("model"),
            "choices": [{"index": 0, "finish_reason": "tool_calls",
                         "message": {"role": "assistant", "content": None, "tool_calls": [call]}}],
            "usage": {"prompt_tokens": 90, "completion_tokens": 20, "total_tokens": 110}}


class PracticeAI:
    def __init__(self, seconds: float = 0.12):
        class Handler(BaseHTTPRequestHandler):
            def log_message(self, *_: Any) -> None:
                pass

            def do_POST(self) -> None:  # noqa: N802
                body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
                time.sleep(seconds)
                data = json.dumps(answer(body)).encode()
                self.send_response(200)
                self.send_header("Content-Type", "application/json")
                self.send_header("Content-Length", str(len(data)))
                self.end_headers()
                self.wfile.write(data)

        self.server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
        self.server.daemon_threads = True
        self.url = f"http://127.0.0.1:{self.server.server_address[1]}/v1"
        threading.Thread(target=self.server.serve_forever, name="practice-ai", daemon=True).start()

    def close(self) -> None:
        self.server.shutdown()
        self.server.server_close()
