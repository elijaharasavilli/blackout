import json

import pytest
from fastapi.testclient import TestClient

from blackout import cli
from blackout.live import create_app, web_folder
from blackout.record import held, record


@pytest.fixture
def web(engine):
    return TestClient(create_app(engine))


def test_attack_and_call(web):
    assert web.post("/api/attack", json={"service": "bank", "attack": "blank"}).json() == {"attacks": {"bank": "blank"}}
    out = web.post("/api/call", json={"city": "guarded", "service": "bank", "round": 0}).json()
    assert out["effect"] == "ok" and len(out["attempts"]) == 2
    assert web.post("/api/attack", json={"service": "*", "attack": None}).json() == {"attacks": {}}


@pytest.mark.parametrize("path, body", [("/api/attack", {"service": "moon", "attack": "lie"}),
                                        ("/api/attack", {"service": "bank", "attack": "x"}),
                                        ("/api/call", {"city": "atlantis", "service": "bank", "round": 0}),
                                        ("/api/call", {"city": "open", "service": "bank", "round": "0"})])
def test_wrong_input_is_a_400(web, path, body):
    assert web.post(path, json=body).status_code == 400


def test_other_websites_are_kept_out(web):
    assert web.get("/api/info", headers={"origin": "https://evil.example"}).status_code == 403
    assert web.get("/api/info", headers={"host": "evil.example"}).status_code == 403
    assert web.get("/api/info", headers={"origin": "http://127.0.0.1:8600"}).status_code == 200


def test_page_is_served(web):
    assert "<title>Blackout" in web.get("/").text


def test_recording_has_the_same_shape_as_the_saved_one(engine):
    fresh = record(engine, watch=1.2, say=lambda _: None)
    saved = json.loads((web_folder() / "data" / "runs.json").read_text(encoding="utf-8"))
    for name, run in fresh["runs"].items():
        for city in run:
            assert set(run[city]) == set(saved["runs"][name][city])
            if saved["practice"]:  # a real model may be wrong sometimes, the practice AI never is
                assert held(run[city]) == held(saved["runs"][name][city]), (name, city)


def test_command_line_explains_missing_parts(capsys):
    with pytest.raises(SystemExit):
        cli.main(["test", "--upstream", "https://x"])
    assert "belong together" in capsys.readouterr().err
    with pytest.raises(SystemExit):
        cli.main(["test", "--upstream", "https://x", "--model", "m"])
    assert "--spare-model" in capsys.readouterr().err
