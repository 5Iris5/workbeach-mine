from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text

from app.config import get_settings
from app.db import SessionLocal
from app.defaults import ensure_defaults
from app.routers import (
    automation,
    auth,
    calendar,
    chat,
    focus_sessions,
    health,
    life,
    moods,
    notes,
    review,
    schedules,
    settings,
    tasks,
)


@asynccontextmanager
async def lifespan(app: FastAPI):
    app_settings = get_settings()
    async with SessionLocal() as session:
        await ensure_defaults(session, app_settings.dev_user_id)
    yield


app = FastAPI(title="ONE DAY API", version="0.1.0", lifespan=lifespan)

app_settings = get_settings()
app.add_middleware(
    CORSMiddleware,
    allow_origins=app_settings.allowed_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(tasks.router)
app.include_router(schedules.router)
app.include_router(notes.router)
app.include_router(moods.router)
app.include_router(settings.router)
app.include_router(health.router)
app.include_router(focus_sessions.router)
app.include_router(calendar.router)
app.include_router(life.router)
app.include_router(review.router)
app.include_router(automation.router)
app.include_router(chat.router)
app.include_router(auth.router)


@app.get("/api/health")
async def healthcheck():
    async with SessionLocal() as session:
        await session.execute(text("SELECT 1"))
    return {"status": "ok"}
