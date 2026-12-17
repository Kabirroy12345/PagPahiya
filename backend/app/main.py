from contextlib import asynccontextmanager
import os
import sys

# Prevent Ultralytics from auto-installing packages or syncing analytics at runtime
os.environ.setdefault("YOLO_AUTOINSTALL", "false")
os.environ.setdefault("ULTRALYTICS_SETTINGS", "false")

from apscheduler.schedulers.background import BackgroundScheduler
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from slowapi.middleware import SlowAPIMiddleware

from app.api import admin, assistant, features, public, safety, staff
from app.api.deps import limiter
from app.core.config import settings
from app.core.database import SessionLocal
from app.core.errors import register_error_handlers
from app.services.escalation import recalculate_all_open_priorities, run_escalation
from app.services.safety_worker import cleanup_old_raw_videos, video_worker


def _hourly_escalation_job() -> None:
    db = SessionLocal()
    try:
        run_escalation(db, actor="system:scheduler")
    finally:
        db.close()


def _daily_priority_job() -> None:
    db = SessionLocal()
    try:
        recalculate_all_open_priorities(db)
    finally:
        db.close()


def _daily_cleanup_job() -> None:
    db = SessionLocal()
    try:
        cleanup_old_raw_videos(db)
    finally:
        db.close()


@asynccontextmanager
async def lifespan(_: FastAPI):
    is_test = settings.DISABLE_BACKGROUND_WORKERS or ("pytest" in sys.modules)
    try:
        from ultralytics import settings as yolo_settings

        yolo_settings.update({"sync": False})
    except Exception:
        pass
    scheduler = None
    if not is_test:
        scheduler = BackgroundScheduler()
        scheduler.add_job(_hourly_escalation_job, "interval", hours=1, id="hourly_escalation")
        scheduler.add_job(_daily_priority_job, "interval", days=1, id="daily_priority")
        scheduler.add_job(_daily_cleanup_job, "interval", days=1, id="daily_raw_video_cleanup")
        scheduler.start()
        video_worker.start()
    try:
        yield
    finally:
        if not is_test:
            video_worker.stop()
            if scheduler:
                scheduler.shutdown(wait=False)


app = FastAPI(
    title="PagPahiya Road Safety API",
    version="1.0.0",
    description="Public road safety platform for two-wheeler riders and pedestrians.",
    lifespan=lifespan,
)

app.state.limiter = limiter
app.add_middleware(SlowAPIMiddleware)
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    response.headers.setdefault("Permissions-Policy", "camera=(), microphone=()")
    return response

register_error_handlers(app)

app.include_router(public.router, prefix="/api")
app.include_router(staff.router, prefix="/api")
app.include_router(admin.router, prefix="/api")
app.include_router(safety.router, prefix="/api")
app.include_router(features.router, prefix="/api")
app.include_router(assistant.router, prefix="/api")


@app.get("/health")
def health_check():
    return {"status": "ok", "service": "pagpahiya-api"}
