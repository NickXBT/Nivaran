"""FastAPI entrypoint for Nivaran — Agentic AI Grievance Command Centre."""

from __future__ import annotations

import asyncio
from contextlib import asynccontextmanager
from pathlib import Path
import uuid

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles

from app.config import Settings, get_settings
from app.db import DatabaseRepository, get_repo
from app.routers.admin import router as admin_router
from app.routers.grievances import router as grievances_router
from app.routers.media import router as media_router
from app.routers.reference import router as reference_router
from app.schemas import DemoTokenRequest, DemoTokenResponse
from app.security import create_access_token
from app.services.sla_service import sweep_open_grievances


@asynccontextmanager
async def lifespan(app: FastAPI):
    repo = get_repo()
    cfg = get_settings()
    stop_event = asyncio.Event()
    sweeper_task: asyncio.Task[None] | None = None

    async def _sla_sweep_loop() -> None:
        interval = max(5, int(cfg.sla_sweep_interval_seconds))
        wait_seconds = min(10, interval)
        while not stop_event.is_set():
            try:
                await asyncio.wait_for(stop_event.wait(), timeout=wait_seconds)
            except asyncio.TimeoutError:
                wait_seconds = interval
                try:
                    await asyncio.to_thread(sweep_open_grievances, repo)
                except Exception:
                    # Keep periodic watchdog alive even if a transient DB poll fails.
                    pass

    if int(cfg.sla_sweep_interval_seconds) > 0:
        sweeper_task = asyncio.create_task(_sla_sweep_loop())
    try:
        yield
    finally:
        stop_event.set()
        if sweeper_task is not None:
            sweeper_task.cancel()
            try:
                await sweeper_task
            except asyncio.CancelledError:
                pass
        repo.close()


def create_app() -> FastAPI:
    settings = get_settings()
    app = FastAPI(
        title="Nivaran — Agentic AI Grievance Redressal API",
        version="0.1.0",
        description="HackFusion 4.0 backend powering Citizen Mobile App & Officer Command Centre.",
        lifespan=lifespan,
    )

    app.add_middleware(
        CORSMiddleware,
        allow_origins=settings.allowed_origins_list or ["*"],
        allow_credentials=True,
        allow_methods=["*"],
        allow_headers=["*"],
    )

    upload_dir = Path("uploads")
    upload_dir.mkdir(parents=True, exist_ok=True)
    app.mount("/uploads", StaticFiles(directory=str(upload_dir)), name="uploads")

    app.include_router(reference_router)
    app.include_router(media_router)
    app.include_router(grievances_router)
    app.include_router(admin_router)

    @app.get("/api/health", tags=["system"])
    def health(
        cfg: Settings = Depends(get_settings),
        repo: DatabaseRepository = Depends(get_repo),
    ) -> dict:
        db_status = repo.health_check()
        return {
            "status": "ok",
            "app": cfg.app_name,
            "env": cfg.app_env,
            "database": db_status,
            "integrations": {
                "postgres": cfg.has_postgres,
                "gemini": cfg.has_gemini,
                "elevenlabs": cfg.has_elevenlabs,
                "langfuse": cfg.has_langfuse,
                "notification_mode": cfg.notification_mode,
            },
        }

    @app.post("/api/auth/demo-token", response_model=DemoTokenResponse, tags=["auth"])
    def issue_demo_token(
        body: DemoTokenRequest,
        cfg: Settings = Depends(get_settings),
    ) -> DemoTokenResponse:
        uid = body.user_id or (
            "officer-demo-01" if body.role == "officer" else f"citizen-{uuid.uuid4().hex[:8]}"
        )
        name = body.name or (
            "District Duty Officer" if body.role == "officer" else "Nanded Citizen"
        )
        token = create_access_token(
            user_id=uid,
            role=body.role,
            display_name=name,
            phone=body.phone,
            department_id=body.department_id,
            settings=cfg,
        )
        return DemoTokenResponse(access_token=token, role=body.role, display_name=name)

    return app


app = create_app()
