"""与 packages/shared 对齐的 camelCase 请求/响应模型。"""

from __future__ import annotations

from datetime import datetime
from typing import Generic, Literal, TypeVar

from pydantic import BaseModel, ConfigDict, Field
from pydantic.alias_generators import to_camel

T = TypeVar("T")


class SchemaBase(BaseModel):
    model_config = ConfigDict(
        alias_generator=to_camel,
        populate_by_name=True,
        from_attributes=True,
    )


class EntitySchema(SchemaBase):
    id: str
    created_at: datetime
    updated_at: datetime
    user_id: str


class TaskOut(EntitySchema):
    title: str
    status: Literal["todo", "done"]
    category: Literal["study", "work"]
    cycle: Literal["day", "week", "month"]
    focus_date: str | None = None


class TaskCreate(SchemaBase):
    title: str = Field(min_length=1, max_length=500)
    category: Literal["study", "work"] = "study"
    focus_date: str | None = None
    cycle: Literal["day", "week", "month"] = "day"


class TaskPatch(SchemaBase):
    status: Literal["todo", "done"] | None = None
    cycle: Literal["day", "week", "month"] | None = None
    focus_date: str | None = None
    title: str | None = None
    category: Literal["study", "work"] | None = None


class ScheduleOut(EntitySchema):
    title: str
    date: str
    start_time: str | None = None
    end_time: str | None = None
    all_day: bool | None = None
    category: Literal["study", "work", "health", "life"] | None = None
    done: bool


class ScheduleCreate(SchemaBase):
    title: str = Field(min_length=1, max_length=500)
    date: str
    start_time: str | None = None
    end_time: str | None = None
    all_day: bool | None = None
    category: Literal["study", "work", "health", "life"] | None = None


class SchedulePatch(SchemaBase):
    done: bool | None = None
    date: str | None = None
    start_time: str | None = None
    end_time: str | None = None
    category: Literal["study", "work", "health", "life"] | None = None
    title: str | None = None


class NoteOut(EntitySchema):
    title: str | None = None
    content: str
    image_url: str | None = None
    tags: list[str] | None = None
    pinned: bool


class NoteInput(SchemaBase):
    title: str | None = None
    content: str | None = None
    image_url: str | None = None
    tags: list[str] | None = None
    pinned: bool | None = None


class MoodEntryOut(EntitySchema):
    date: str
    mood: Literal["worried", "frown", "meh", "laugh"]


class MoodPut(SchemaBase):
    mood: Literal["worried", "frown", "meh", "laugh"]


class SettingsOut(EntitySchema):
    off_work_time: str


class SettingsPatch(SchemaBase):
    off_work_time: str = Field(pattern=r"^\d{2}:\d{2}$")


class HabitOut(EntitySchema):
    name: str
    icon: str | None = None
    sort_order: int | None = None
    domain: Literal["daily", "health"] | None = None


class HabitCreate(SchemaBase):
    name: str = Field(min_length=1, max_length=200)
    icon: str | None = None


class HabitCheckInOut(EntitySchema):
    habit_id: str
    date: str
    done: bool
    checked_in_at: str | None = None
    water_ml: int | None = None
    selected_items: list[str] | None = None
    weight_kg: float | None = None
    exercise_types: list[str] | None = None
    exercise_minutes: int | None = None
    after_exercise_weight_kg: float | None = None
    reason: str | None = None


class HabitCheckInCreate(SchemaBase):
    habit_id: str
    date: str
    done: bool
    checked_in_at: str | None = None
    water_ml: float | None = None
    selected_items: list[str] | None = None
    weight_kg: float | None = None
    exercise_types: list[str] | None = None
    exercise_minutes: float | None = None
    after_exercise_weight_kg: float | None = None
    reason: str | None = None


class HealthGoalOut(EntitySchema):
    sleep_time: str
    sleep_time_updated_week: str | None = None
    wake_time: str
    water_target_ml: int
    start_weight_kg: float | None = None
    target_weight_kg: float | None = None
    exercise_weight_kg: float | None = None


class HealthGoalPatch(SchemaBase):
    sleep_time: str | None = None
    wake_time: str | None = None
    water_target_ml: float | None = None
    start_weight_kg: float | None = None
    target_weight_kg: float | None = None
    exercise_weight_kg: float | None = None


class FocusTopicOut(EntitySchema):
    name: str
    color: str | None = None
    sort_order: int
    built_in: bool


class FocusGoalOut(EntitySchema):
    date: str
    target_minutes: int


class FocusGoalUpsert(SchemaBase):
    target_minutes: float


class FocusSessionCreate(SchemaBase):
    topic_id: str
    duration_minutes: int = Field(ge=1)
    duration_mode: Literal["default", "custom"] = "default"
    started_at: str
    ended_at: str
    task_id: str | None = None
    status: Literal["completed", "abandoned"] = "completed"


class FocusSessionOut(EntitySchema):
    minutes: int
    elapsed_minutes: int
    date: str
    topic_id: str
    topic_name: str
    duration_minutes: int
    duration_mode: Literal["default", "custom"]
    status: Literal["completed", "abandoned"]
    started_at: str
    ended_at: str
    task_id: str | None = None


class FocusTopicStat(SchemaBase):
    topic_id: str
    topic_name: str
    minutes: int
    count: int


class FocusCheckInSlots(SchemaBase):
    morning: bool
    afternoon: bool
    evening: bool


class FocusSummary(SchemaBase):
    date: str
    period: Literal["day", "week", "month"]
    from_: str = Field(alias="from")
    to: str
    total_minutes: int
    session_count: int
    abandoned_count: int
    by_topic: list[FocusTopicStat]
    streak_days: int
    check_in_slots: FocusCheckInSlots


class PaginatedResponse(SchemaBase, Generic[T]):
    items: list[T]
    total: int
    page: int
    page_size: int


class AnnualGoalBlock(SchemaBase):
    id: str
    type: Literal["text", "check"]
    text: str
    checked: bool | None = None


class AnnualGoalOut(EntitySchema):
    year: int
    blocks: list[AnnualGoalBlock]


class AnnualGoalCreate(SchemaBase):
    year: int | None = None
    blocks: list[AnnualGoalBlock] = Field(default_factory=list)


class AnnualGoalPatch(SchemaBase):
    blocks: list[AnnualGoalBlock]


class AnniversaryOut(EntitySchema):
    title: str
    date: str
    repeat_yearly: bool
    note: str | None = None


class AnniversaryCreate(SchemaBase):
    title: str = Field(min_length=1, max_length=200)
    date: str = Field(min_length=10, max_length=10)
    repeat_yearly: bool = False
    note: str | None = None


class AnniversaryPatch(SchemaBase):
    title: str | None = None
    date: str | None = None
    repeat_yearly: bool | None = None
    note: str | None = None


class LifeCardOut(EntitySchema):
    title: str
    date: str
    image_url: str | None = None
    tags: list[str]
    content: str


class LifeCardCreate(SchemaBase):
    title: str = Field(min_length=1, max_length=300)
    date: str | None = None
    image_url: str | None = None
    tags: list[str] = Field(default_factory=list)
    content: str = ""


class LifeCardPatch(SchemaBase):
    title: str | None = None
    date: str | None = None
    image_url: str | None = None
    tags: list[str] | None = None
    content: str | None = None


class DailySummarySleep(SchemaBase):
    mode: Literal["duration", "partial", "none"]
    hours: float | None = None
    text: str


class DailySummaryOut(SchemaBase):
    date: str
    mood: Literal["worried", "frown", "meh", "laugh"] | None = None
    sleep: DailySummarySleep
    tasks_done: int
    tasks_total: int
    schedule_count: int
    health_done: int
    health_total: int
    focus_minutes: int
    note_count: int
    holiday_name: str | None = None
    anniversary_titles: list[str]


class AutomationTriggerSchema(SchemaBase):
    type: Literal["cron", "once", "manual"]
    cron: str | None = None
    run_at: str | None = None


class AutomationTaskCreate(SchemaBase):
    name: str = Field(min_length=1, max_length=300)
    schedule: str = Field(min_length=1, max_length=100)
    status: Literal["active", "paused"] | None = None
    trigger: AutomationTriggerSchema | None = None
    handler: Literal["command", "workflow", "fetch_and_store"] | None = None
    config: dict | None = None


class AutomationTaskOut(EntitySchema):
    name: str
    schedule: str
    status: Literal["active", "paused"]
    trigger: AutomationTriggerSchema | None = None
    handler: Literal["command", "workflow", "fetch_and_store"] | None = None
    config: dict | None = None
    last_run_at: str | None = None
    next_run_at: str | None = None


class AutomationRunOut(SchemaBase):
    id: str
    task_id: str
    status: Literal["running", "done", "failed"]
    started_at: str
    finished_at: str | None = None
    summary: str | None = None
    error: str | None = None
    artifacts: list[dict] | None = None
    user_id: str


class ChatSessionOut(EntitySchema):
    title: str


class ChatSessionCreate(SchemaBase):
    title: str | None = None


class ChatActionUndoOut(SchemaBase):
    entity_type: str
    entity_id: str
    method: Literal["DELETE", "PATCH"]
    path: str
    body: dict | None = None


class ChatActionOut(SchemaBase):
    id: str
    type: str
    label: str
    detail: str | None = None
    entity_type: str | None = None
    entity_id: str | None = None
    target_path: str | None = None
    undoable: bool | None = None
    undo: ChatActionUndoOut | None = None


class ChatClarificationOptionOut(SchemaBase):
    id: str
    label: str
    value: str


class ChatClarificationOut(SchemaBase):
    reason: str
    question: str
    options: list[ChatClarificationOptionOut]
    pending_action_id: str | None = None


class CommandTriggerSchema(SchemaBase):
    type: Literal["immediate", "once", "recurring"]
    run_at: str | None = None
    cron: str | None = None


class CommandSchema(SchemaBase):
    id: str
    type: str
    payload: dict
    trigger: CommandTriggerSchema
    user_id: str
    status: Literal["pending", "running", "done", "failed", "canceled"]
    idempotency_key: str
    source: Literal["chat", "automation", "mcp"]
    created_at: datetime
    updated_at: datetime


class PendingActionOut(SchemaBase):
    id: str
    action_hash: str
    user_id: str
    status: Literal["pending", "confirmed", "expired", "canceled"]
    command: CommandSchema
    preview: str
    expires_at: datetime
    created_at: datetime


class ChatMessageOut(SchemaBase):
    id: str
    role: Literal["user", "assistant"]
    content: str
    created_at: datetime
    user_id: str
    session_id: str | None = None
    risk_level: str | None = None
    actions: list[ChatActionOut] | None = None
    clarification: ChatClarificationOut | None = None
    daily_summary: DailySummaryOut | None = None
    push_preview: bool = False
    pending_action_id: str | None = None


class ChatSendRequest(SchemaBase):
    session_id: str | None = None
    content: str


class ChatTurnResponse(SchemaBase):
    session: ChatSessionOut
    user_message: ChatMessageOut
    assistant_message: ChatMessageOut
    pending_action: PendingActionOut | None = None


class PendingConfirmRequest(SchemaBase):
    confirm: bool = False


class PendingConfirmResponse(SchemaBase):
    content: str
    risk_level: str | None = None
    actions: list[ChatActionOut] | None = None


class LoginRequest(SchemaBase):
    username: str = Field(min_length=1, max_length=64)
    password: str = Field(min_length=1, max_length=200)


class UserProfileOut(SchemaBase):
    id: str
    username: str
    display_name: str | None = None
    avatar_url: str | None = None
    auth_mode: str = "dev"


class UserProfilePatch(SchemaBase):
    display_name: str | None = None
    avatar_url: str | None = None
