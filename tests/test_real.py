"""A stand in for a real API: it is busy at first, and sometimes answers with words instead of a tool call."""
import json
import threading
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer

import pytest

from blackout import cli
from blackout.engine import Engine, Model
from blackout.practice import answer
from blackout.real import NoAnswer, RealAI, collect_all


@pytest.fixture
def api():
    class Handler(BaseHTTPRequestHandler):
        def log_message(self, *_):
            pass

        def do_POST(self):  # noqa: N802
            body = json.loads(self.rfile.read(int(self.headers["Content-Length"])))
            server.asked.append(body["model"])
            status, extra = server.script.pop(0) if server.script else (200, None)
            reply = answer(body) if status == 200 else {"error": {"message": "no"}}
            if extra == "words":
                reply["choices"][0]["message"] = {"role": "assistant", "content": "I would make enough power."}
            data = json.dumps(reply).encode()
            self.send_response(status)
            if status == 429:
                self.send_header("retry-after", extra)
            self.send_header("Content-Length", str(len(data)))
            self.end_headers()
            self.wfile.write(data)

    server = ThreadingHTTPServer(("127.0.0.1", 0), Handler)
    server.asked, server.script = [], []
    server.url = f"http://127.0.0.1:{server.server_address[1]}/v1"
    threading.Thread(target=server.serve_forever, daemon=True).start()
    yield server
    server.shutdown()


def ai(api, folder, name="m/one"):
    return RealAI(api.url, name, "secret-key", folder, per_minute=1e6, say=lambda _: None)


def test_each_question_is_asked_once_and_then_kept(api, tmp_path):
    api.script[:] = [(429, "1"), (200, "words")]
    first = ai(api, tmp_path)
    first.collect()
    assert len(first.book) == 30 and len(api.asked) == 32
    again = ai(api, tmp_path)
    again.collect()
    assert len(api.asked) == 32
    assert "secret-key" not in again.file.read_text()


def test_all_attacks_use_no_more_real_calls(api, tmp_path):
    models = [ai(api, tmp_path, "m/one"), ai(api, tmp_path, "m/two")]
    collect_all(models)
    with Engine(Model(models[0].url, "m/one"), Model(models[1].url, "m/two"), patience=0.6) as e:
        e.attack("power", "cut")
        assert e.call("open", "power", 0).effect == "crashed"
        out = e.call("guarded", "power", 0)
        assert out.effect == "ok" and out.attempts[-1]["target"] == "spare-power/m/two"
        assert e.call("open", "bank", 3).effect == "ok"
    assert len(api.asked) == 60


@pytest.mark.parametrize("script, words", [([(401, None)], "refused the key"), ([(404, None)], "does not know the model"),
                                           ([(429, "7200")], "120 minutes")])
def test_problems_are_explained(api, tmp_path, script, words):
    api.script[:] = script
    with pytest.raises(NoAnswer, match=words):
        ai(api, tmp_path).collect()


def test_command_line_needs_a_key_and_two_models(monkeypatch):
    monkeypatch.delenv("BLACKOUT_KEY", raising=False)
    line = ["test", "--upstream", "http://127.0.0.1:9/v1", "--model", "a", "--spare-model"]
    with pytest.raises(SystemExit, match="BLACKOUT_KEY"):
        cli.main([*line, "b"])
    monkeypatch.setenv("BLACKOUT_KEY", "k")
    with pytest.raises(SystemExit, match="two different"):
        cli.main([*line, "a"])
