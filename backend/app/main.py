"""Main FastAPI application integrating Commerce REST API, Genie Agent SSE, and remote MCP (/mcp)."""

from __future__ import annotations

import asyncio
import contextlib
import logging
from contextlib import asynccontextmanager

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.config import get_settings
from app.db import SessionLocal, init_db
from app.mcp_server import create_mcp_http_app, mcp
from app.routes import auth, cart, catalog, chat, health, orders, profile
from app.services.guardrails import GuardrailViolationError
from app.services.lifecycle_worker import run_lifecycle_worker
from app.services.seeder import seed_catalog

logging.basicConfig(level=logging.INFO, format="%(asctime)s %(levelname)s %(name)s: %(message)s")
logger = logging.getLogger(__name__)


def create_app() -> FastAPI:
    settings = get_settings()
    mcp_http_app = create_mcp_http_app()

    @asynccontextmanager
    async def lifespan(_app: FastAPI):
        try:
            init_db()
            with SessionLocal() as db:
                try:
                    seed_catalog(db, only_if_empty=True)
                except Exception:
                    db.rollback()
                    logger.exception("Auto-seed skipped or contended during startup.")
        except Exception:
            logger.exception("Database init failed during startup; check DATABASE_URL.")

        stop_event = asyncio.Event()
        worker_task: asyncio.Task | None = None
        if settings.should_run_lifecycle_worker:
            worker_task = asyncio.create_task(run_lifecycle_worker(stop_event))

        async with mcp.session_manager.run():
            logger.info("Twiggy Genie API + MCP Streamable HTTP (/mcp) ready.")
            yield

        stop_event.set()
        if worker_task:
            worker_task.cancel()
            with contextlib.suppress(asyncio.CancelledError):
                await worker_task

    app = FastAPI(
        title=settings.app_name,
        version="1.0.0",
        description=(
            "End-to-end AI food ordering platform with Commerce REST API, "
            "Remote Streamable HTTP MCP Server (/mcp), non-negotiable safety guardrails, "
            "and streaming Genie AI Agent."
        ),
        lifespan=lifespan,
    )

    # Remote MCP Streamable HTTP endpoint at /mcp and /mcp/ without 307 redirects.
    # Register before CORSMiddleware so CORS headers apply to browser MCP clients (e.g., MCP Inspector).
    class _MCPPathRewriteMiddleware:
        def __init__(self, inner_app):
            self.inner_app = inner_app

        async def __call__(self, scope, receive, send):
            if scope["type"] == "http" and scope.get("path") in ("/mcp", "/mcp/"):
                rewritten = dict(scope)
                rewritten["path"] = "/"
                rewritten["raw_path"] = b"/"
                rewritten["root_path"] = scope.get("root_path", "")
                await mcp_http_app(rewritten, receive, send)
                return
            await self.inner_app(scope, receive, send)

    app.add_middleware(_MCPPathRewriteMiddleware)
    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.cors_origin_list(),
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
        expose_headers=["Mcp-Session-Id"],
    )

    @app.exception_handler(GuardrailViolationError)
    async def guardrail_exception_handler(
        _request: Request, exc: GuardrailViolationError
    ) -> JSONResponse:
        return JSONResponse(
            status_code=exc.status_code,
            content={
                "error": exc.code,
                "message": exc.message,
                "details": exc.details,
            },
        )

    @app.exception_handler(ValueError)
    async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
        return JSONResponse(
            status_code=422,
            content={"error": "INVALID_INPUT", "message": str(exc)},
        )

    # REST routes
    app.include_router(health.router)
    app.include_router(auth.router)
    app.include_router(profile.router)
    app.include_router(catalog.router)
    app.include_router(cart.router)
    app.include_router(orders.router)
    app.include_router(chat.router)

    return app


app = create_app()
