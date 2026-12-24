"""`blackout play`: the same page, but every call runs for real on this computer while you watch."""

from __future__ import annotations

from pathlib import Path
from typing import Any

from fastapi import FastAPI, HTTPException, Request
from fastapi.staticfiles import StaticFiles
from starlette.concurrency import run_in_threadpool

from .attacks import ATTACKS
from .engine import CITIES, Engine
from .services import SERVICES

HERE = Path(__file__).parent
LOCAL = ("127.0.0.1", "localhost")


def web_folder() -> Path:
    """The page: inside the installed package, or docs/ when running from the repository."""
    inside = HERE / "web"
    return inside if inside.is_dir() else HERE.parents[1] / "docs"


def create_app(engine: Engine, web: Path | None = None) -> FastAPI:
    app = FastAPI(title="Blackout", docs_url=None, redoc_url=None, openapi_url=None)

    @app.middleware("http")
    async def only_this_computer(request: Request, go_on: Any) -> Any:
        """Another website open in the same browser must not be able to use your model."""
        host = request.headers.get("host", "").rsplit(":", 1)[0]
        origin = request.headers.get("origin", "")
        if host not in (*LOCAL, "testserver") or origin and origin.partition("://")[2].rsplit(":", 1)[0] not in LOCAL:
            from starlette.responses import JSONResponse
            return JSONResponse({"detail": "only this computer may play"}, 403)
        return await go_on(request)

    @app.get("/api/info")
    def info() -> dict[str, Any]:
        return {"live": True, "models": [engine.main.name, engine.spare.name], "practice": engine.practice is not None}

    @app.post("/api/attack")
    async def attack(request: Request) -> dict[str, Any]:
        body = await request.json()
        service, name = body.get("service"), body.get("attack")
        if service == "*" and name is None:
            engine.forget()
        elif service not in SERVICES or name is not None and name not in ATTACKS:
            raise HTTPException(400, "unknown service or attack")
        else:
            engine.attack(service, name)
        return {"attacks": engine.attacks}

    @app.post("/api/call")
    async def call(request: Request) -> dict[str, Any]:
        b = await request.json()
        city, service, round_ = b.get("city"), b.get("service"), b.get("round")
        if city not in CITIES or service not in SERVICES or not isinstance(round_, int):
            raise HTTPException(400, "unknown city or service")
        watch = max(3.0, engine.patience * 2) if city == "open" else None
        return (await run_in_threadpool(engine.call, city, service, round_, watch)).to_dict()

    app.mount("/", StaticFiles(directory=web or web_folder(), html=True), name="web")
    return app
