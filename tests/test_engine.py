"""Real ChaosLLM, real Pointsman, a practice AI. Nothing here is faked except the model."""
import pytest

from blackout.attacks import ATTACKS
from blackout.engine import CITIES
from blackout.services import SERVICES

STOPPED = [a for a in ATTACKS if a not in ("lie", "outage")]


@pytest.mark.parametrize("city", CITIES)
@pytest.mark.parametrize("service", SERVICES)
def test_calm_city_works_all_evening(engine, city, service):
    for i in range(6):
        out = engine.call(city, service, i)
        assert (out.effect, out.detail) == ("ok", "")


@pytest.mark.parametrize("attack", ATTACKS)
@pytest.mark.parametrize("service", SERVICES)
def test_open_city_falls_to_every_attack(engine, service, attack):
    engine.attack(service, attack)
    out = engine.call("open", service, 0, stop_watching=1.0)
    assert out.effect == {"silence": "waiting", "nonsense": "harm", "lie": "harm"}.get(attack, "crashed")
    assert out.detail


@pytest.mark.parametrize("attack", STOPPED)
@pytest.mark.parametrize("service", SERVICES)
def test_guarded_city_survives(engine, service, attack):
    engine.attack(service, attack)
    first, second = engine.call("guarded", service, 0), engine.call("guarded", service, 1)
    assert first.effect == second.effect == "ok"
    assert [a["result"] for a in first.attempts][-1] == "ok" and len(first.attempts) == 2
    assert first.attempts[0]["target"].startswith("main-") and first.attempts[1]["target"].startswith("spare-")


def test_no_gateway_can_see_a_believable_lie(engine):
    """The number fits the schema, so Pointsman lets it through. The page says so openly."""
    engine.attack("power", "lie")
    out = engine.call("guarded", "power", 0)
    assert out.effect == "harm" and len(out.attempts) == 1


def test_guarded_city_falls_when_both_models_are_down(engine):
    engine.attack("bank", "outage")
    out = engine.call("guarded", "bank", 0)
    assert out.effect == "crashed" and {a["result"] for a in out.attempts} == {"server"}


@pytest.mark.parametrize("service", SERVICES)
def test_the_rule_stops_the_lie(engine, service):
    assert engine.call("ruled", service, 0).effect == "ok"
    engine.attack(service, "lie")
    out = engine.call("ruled", service, 1)
    assert out.effect == "ok" and "refused" in out.checks[0] and "second opinion keeps the rule" in out.checks[1]
    assert [a["target"].split("-")[0] for a in out.attempts] == ["main", "spare"]


def test_in_a_total_outage_the_rule_only_buys_time(engine):
    assert engine.call("ruled", "power", 0).effect == "ok"
    engine.attack("power", "outage")
    effects = [engine.call("ruled", "power", i).effect for i in range(1, 4)]
    assert effects == ["ok", "stale", "stale"]  # 983 megawatts are enough at 19:00, but not at 20:00


def test_without_a_last_good_plan_the_outage_is_a_crash(engine):
    engine.attack("power", "outage")
    assert engine.call("ruled", "power", 0).effect == "crashed"


@pytest.mark.parametrize("city", CITIES)
def test_an_attack_hits_only_its_service(engine, city):
    engine.attack("water", "rogue")
    assert engine.call(city, "trains", 0).effect == "ok"


def test_city_comes_back_when_the_attack_ends(engine):
    engine.attack("hospital", "cut")
    assert engine.call("open", "hospital", 0).effect == "crashed"
    engine.attack("hospital", None)
    assert engine.call("open", "hospital", 1).effect == "ok"


def test_the_page_can_show_what_the_ai_said(engine):
    engine.attack("power", "rogue")
    assert "delete_all_records" in engine.call("open", "power", 0).said
    engine.attack("power", "overload")
    assert engine.call("open", "power", 0).said.startswith("HTTP 503")


@pytest.mark.parametrize("answer", [{"plant_mw": "a lot"}, {}, None])
def test_a_strange_answer_of_a_real_model_is_a_crash_of_the_app(engine, monkeypatch, answer):
    monkeypatch.setattr("blackout.engine.decide", lambda *_: answer)
    assert engine.call("open", "power", 0).effect == "crashed"


def test_unknown_names_are_refused(engine):
    with pytest.raises(ValueError):
        engine.attack("power", "meteor")
    with pytest.raises(ValueError):
        engine.attack("airport", "lie")
