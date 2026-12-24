"""The protections of "Protect the city": the app is really asked, and the file for the website must tell the same."""
import json
from pathlib import Path

import pytest

from blackout.services import SERVICES
from blackout.shield import FAILURES, PROTECTIONS, Lab, chosen, fits, key

DATA = json.loads((Path(__file__).parent.parent / "docs" / "data" / "shields.json").read_text(encoding="utf-8"))


@pytest.fixture(scope="module")
def lab():
    with Lab() as it:
        yield it


def test_a_set_and_its_number():
    assert all(key(chosen(k)) == k for k in range(64))
    assert chosen(0) == frozenset() and len(chosen(63)) == len(PROTECTIONS)


def test_the_form():
    power = SERVICES["power"]
    assert fits(power, {"plant_mw": 900})
    for bad in ({}, {"plant_mw": -1}, {"plant_mw": "a lot"}, {"plant_mw": True}, {"plant_mw": 900, "x": 1}, None, [900]):
        assert not fits(power, bad)


@pytest.mark.parametrize("on", [set(), set(PROTECTIONS)])
def test_a_calm_evening_needs_no_protection(lab, on):
    assert lab.effects(frozenset(on), None)[0] == ["oooo"] * 5


@pytest.mark.parametrize("attack, on, stopped", [
    ("silence", {"limit", "second"}, True), ("silence", {"second"}, False), ("slow", {"limit", "second"}, True),
    ("overload", {"second"}, True), ("overload", {"again"}, False), ("blank", {"second"}, True), ("cut", {"second"}, True),
    ("rogue", {"second"}, True), ("words", {"second"}, True), ("words", {"check"}, False),
    ("nonsense", {"check", "second"}, True), ("nonsense", {"second"}, False), ("type", {"check", "second"}, True),
    ("type", {"second"}, False), ("lie", {"rule", "second"}, True), ("lie", {"check", "second"}, False),
    ("sleepy", {"again"}, True), ("sleepy", set(), False), ("outage", set(PROTECTIONS), False)])
def test_what_stops_what(lab, attack, on, stopped):
    letters, _ = lab.effects(frozenset(on), attack)
    assert all(e == "oooo" for e in letters) is stopped
    assert " ".join(letters) == DATA["table"][attack][key(on)][0], "docs/data/shields.json is old: run `blackout shields`"


def test_the_file_is_complete():
    assert list(DATA["table"]) == list(FAILURES) == list(DATA["attacks"])
    assert [(p["name"], p["cost"]) for p in DATA["protections"]] == [(p.name, p.cost) for p in PROTECTIONS.values()]
    for rows in DATA["table"].values():
        assert len(rows) == 64 and all(len(e.split()) == 5 and set(e) <= set("owchs ") for e, _ in rows)


def test_more_protection_is_never_worse():
    good = {"o": 2, "s": 1}
    for name, rows in DATA["table"].items():
        for k in range(64):
            for i in range(len(PROTECTIONS)):
                a, b = rows[k][0], rows[k | 1 << i][0]
                assert all(good.get(y, 0) >= good.get(x, 0) for x, y in zip(a, b, strict=True)), (name, chosen(k), chosen(k | 1 << i))
