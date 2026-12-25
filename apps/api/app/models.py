"""ONE DAY 数据库模型：所有实体包含 user_id，由服务端推导，按用户严格隔离。"""

from __future__ import annotations

from datetime import datetime

from sqlalchemy import Boolean, DateTime, Integer, JSON, PrimaryKeyConstraint, String, UniqueConstraint
from sqlalchemy.orm import DeclarativeBase, Mapped, mapped_column


class Base(DeclarativeBase):
    pass


class EntityMixin:
    id: Mapped[str] = mapped_column(String(36), primary_key=True)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class User(Base):
    """登录账号：id 即所有业务表引用的 userId，与可变更的 username 解耦。"""

    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(64), primary_key=True)
    username: Mapped[str] = mapped_column(String(64), nullable=False, unique=True)
    password_hash: Mapped[str] = mapped_column(String(200), nullable=False)
    display_name: Mapped[str | None] = mapped_column(String(40), nullable=True)
    avatar_url: Mapped[str | None] = mapped_column(String, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class Task(EntityMixin, Base):
    __tablename__ = "tasks"

    title: Mapped[str] = mapped_column(String(500), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="todo")
    category: Mapped[str] = mapped_column(String(16), nullable=False, default="study")
    cycle: Mapped[str] = mapped_column(String(16), nullable=False, default="day")
    focus_date: Mapped[str | None] = mapped_column(String(10), nullable=True, index=True)


class Schedule(EntityMixin, Base):
    __tablename__ = "schedules"

    title: Mapped[str] = mapped_column(String(500), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    start_time: Mapped[str | None] = mapped_column(String(10), nullable=True)
    end_time: Mapped[str | None] = mapped_column(String(10), nullable=True)
    all_day: Mapped[bool | None] = mapped_column(Boolean, nullable=True)
    category: Mapped[str | None] = mapped_column(String(16), nullable=True)
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class Note(EntityMixin, Base):
    __tablename__ = "notes"

    title: Mapped[str | None] = mapped_column(String(300), nullable=True)
    content: Mapped[str] = mapped_column(String, nullable=False)
    image_url: Mapped[str | None] = mapped_column(String, nullable=True)
    tags: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    pinned: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class MoodEntry(EntityMixin, Base):
    __tablename__ = "mood_entries"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_mood_user_date"),)

    date: Mapped[str] = mapped_column(String(10), nullable=False)
    mood: Mapped[str] = mapped_column(String(16), nullable=False)


class UserSettings(Base):
    __tablename__ = "user_settings"
    __table_args__ = (PrimaryKeyConstraint("id", "user_id"),)

    id: Mapped[str] = mapped_column(String(36), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    off_work_time: Mapped[str] = mapped_column(String(5), nullable=False, default="18:00")


class Habit(Base):
    __tablename__ = "habits"
    __table_args__ = (PrimaryKeyConstraint("id", "user_id"),)

    id: Mapped[str] = mapped_column(String(36), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    name: Mapped[str] = mapped_column(String(200), nullable=False)
    icon: Mapped[str | None] = mapped_column(String(40), nullable=True)
    sort_order: Mapped[int | None] = mapped_column(Integer, nullable=True)
    domain: Mapped[str | None] = mapped_column(String(16), nullable=True, default="daily")


class HabitCheckIn(EntityMixin, Base):
    __tablename__ = "habit_check_ins"
    __table_args__ = (
        UniqueConstraint("user_id", "habit_id", "date", name="uq_checkin_user_habit_date"),
    )

    habit_id: Mapped[str] = mapped_column(String(64), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    done: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    checked_in_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    water_ml: Mapped[int | None] = mapped_column(Integer, nullable=True)
    selected_items: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    weight_kg: Mapped[float | None] = mapped_column(nullable=True)
    exercise_types: Mapped[list[str] | None] = mapped_column(JSON, nullable=True)
    exercise_minutes: Mapped[int | None] = mapped_column(Integer, nullable=True)
    after_exercise_weight_kg: Mapped[float | None] = mapped_column(nullable=True)
    reason: Mapped[str | None] = mapped_column(String(500), nullable=True)


class HealthGoal(Base):
    __tablename__ = "health_goals"
    __table_args__ = (PrimaryKeyConstraint("id", "user_id"),)

    id: Mapped[str] = mapped_column(String(36), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    sleep_time: Mapped[str] = mapped_column(String(5), nullable=False, default="23:30")
    sleep_time_updated_week: Mapped[str | None] = mapped_column(String(10), nullable=True)
    wake_time: Mapped[str] = mapped_column(String(5), nullable=False, default="09:00")
    water_target_ml: Mapped[int] = mapped_column(Integer, nullable=False, default=1200)
    start_weight_kg: Mapped[float | None] = mapped_column(nullable=True)
    target_weight_kg: Mapped[float | None] = mapped_column(nullable=True)
    exercise_weight_kg: Mapped[float | None] = mapped_column(nullable=True)


class FocusTopic(Base):
    __tablename__ = "focus_topics"
    __table_args__ = (PrimaryKeyConstraint("id", "user_id"),)

    id: Mapped[str] = mapped_column(String(36), nullable=False)
    user_id: Mapped[str] = mapped_column(String(64), nullable=False, index=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    updated_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)
    name: Mapped[str] = mapped_column(String(100), nullable=False)
    color: Mapped[str | None] = mapped_column(String(32), nullable=True)
    sort_order: Mapped[int] = mapped_column(Integer, nullable=False, default=0)
    built_in: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)


class FocusGoal(EntityMixin, Base):
    __tablename__ = "focus_goals"
    __table_args__ = (UniqueConstraint("user_id", "date", name="uq_focus_goal_user_date"),)

    date: Mapped[str] = mapped_column(String(10), nullable=False)
    target_minutes: Mapped[int] = mapped_column(Integer, nullable=False)


class FocusSession(EntityMixin, Base):
    __tablename__ = "focus_sessions"

    minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    elapsed_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    topic_id: Mapped[str] = mapped_column(String(64), nullable=False)
    topic_name: Mapped[str] = mapped_column(String(100), nullable=False)
    duration_minutes: Mapped[int] = mapped_column(Integer, nullable=False)
    duration_mode: Mapped[str] = mapped_column(String(16), nullable=False, default="default")
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="completed")
    started_at: Mapped[str] = mapped_column(String(64), nullable=False)
    ended_at: Mapped[str] = mapped_column(String(64), nullable=False)
    task_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class AnnualGoal(EntityMixin, Base):
    __tablename__ = "annual_goals"
    __table_args__ = (UniqueConstraint("user_id", "year", name="uq_annual_goal_user_year"),)

    year: Mapped[int] = mapped_column(Integer, nullable=False)
    blocks: Mapped[list[dict]] = mapped_column(JSON, nullable=False, default=list)


class Anniversary(EntityMixin, Base):
    __tablename__ = "anniversaries"

    title: Mapped[str] = mapped_column(String(200), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    repeat_yearly: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    note: Mapped[str | None] = mapped_column(String(500), nullable=True)


class LifeCard(EntityMixin, Base):
    __tablename__ = "life_cards"

    title: Mapped[str] = mapped_column(String(300), nullable=False)
    date: Mapped[str] = mapped_column(String(10), nullable=False, index=True)
    image_url: Mapped[str | None] = mapped_column(String, nullable=True)
    tags: Mapped[list[str]] = mapped_column(JSON, nullable=False, default=list)
    content: Mapped[str] = mapped_column(String, nullable=False, default="")


class AppMeta(Base):
    """按用户记录一次性初始化标记，避免删空数据后默认项复活。"""

    __tablename__ = "app_meta"
    __table_args__ = (UniqueConstraint("user_id", "key", name="uq_app_meta_user_key"),)

    user_id: Mapped[str] = mapped_column(String(64), primary_key=True)
    key: Mapped[str] = mapped_column(String(64), primary_key=True)
    value: Mapped[str] = mapped_column(String(64), nullable=False)


class ChatSession(EntityMixin, Base):
    __tablename__ = "chat_sessions"

    title: Mapped[str] = mapped_column(String(100), nullable=False, default="新对话")


class ChatMessage(EntityMixin, Base):
    __tablename__ = "chat_messages"

    session_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    role: Mapped[str] = mapped_column(String(16), nullable=False)
    content: Mapped[str] = mapped_column(String, nullable=False)
    risk_level: Mapped[str | None] = mapped_column(String(4), nullable=True)
    actions: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
    clarification: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    daily_summary: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    push_preview: Mapped[bool] = mapped_column(Boolean, nullable=False, default=False)
    pending_action_id: Mapped[str | None] = mapped_column(String(36), nullable=True)


class PendingAction(EntityMixin, Base):
    __tablename__ = "pending_actions"

    action_hash: Mapped[str] = mapped_column(String(64), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="pending")
    command: Mapped[dict] = mapped_column(JSON, nullable=False)
    preview: Mapped[str] = mapped_column(String(500), nullable=False)
    expires_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), nullable=False)


class AutomationTask(EntityMixin, Base):
    __tablename__ = "automation_tasks"

    name: Mapped[str] = mapped_column(String(300), nullable=False)
    schedule: Mapped[str] = mapped_column(String(100), nullable=False)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="active")
    trigger: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    handler: Mapped[str | None] = mapped_column(String(32), nullable=True)
    config: Mapped[dict | None] = mapped_column(JSON, nullable=True)
    last_run_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    next_run_at: Mapped[str | None] = mapped_column(String(64), nullable=True)


class AutomationRun(EntityMixin, Base):
    __tablename__ = "automation_runs"

    task_id: Mapped[str] = mapped_column(String(36), nullable=False, index=True)
    status: Mapped[str] = mapped_column(String(16), nullable=False, default="done")
    started_at: Mapped[str] = mapped_column(String(64), nullable=False)
    finished_at: Mapped[str | None] = mapped_column(String(64), nullable=True)
    summary: Mapped[str | None] = mapped_column(String(500), nullable=True)
    error: Mapped[str | None] = mapped_column(String(500), nullable=True)
    artifacts: Mapped[list[dict] | None] = mapped_column(JSON, nullable=True)
