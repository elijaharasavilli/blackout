import pytest

from blackout.engine import Engine


@pytest.fixture(scope="session")
def _engine():
    with Engine(patience=0.6) as e:
        yield e


@pytest.fixture
def engine(_engine):
    _engine.forget()
    yield _engine
    _engine.forget()
