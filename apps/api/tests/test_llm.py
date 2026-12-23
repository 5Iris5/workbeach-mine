import json

import httpx
import pytest
from sqlalchemy import select

from app.config import Settings
from app.date_utils import today_key
from app.models import Task
from tests.conftest import api_client_with_factory, run_api_test


def _fake_settings(**overrides) -> Settings:
    return Settings(**{
        "llm_base_url": "https://llm.example.com/v1",
        "llm_api_key": "sk-test-not-real",
        "llm_model": "fake-chat",
        "llm_enabled": True,
        "llm_timeout_seconds": 5,
        **overrides,
    })


def test_llm_disabled_uses_rule_engine(monkeypatch):
    async def scenario():
        monkeypatch.setattr("app.routers.chat.get_settings", lambda: _fake_settings(llm_enabled=False))
        async with api_client_with_factory() as (client, _):
            resp = await client.post("/api/chat", json={"content": "加个工作任务：明天交周报"})
            assert resp.status_code == 201
            assert resp.headers["X-Chat-Engine"] == "rules"
            assert resp.json()["assistantMessage"]["actions"][0]["type"] == "create_task"
    run_api_test(scenario())


def test_llm_function_calling_writes_via_tool_registry(monkeypatch):
    captured = {}

    def handler(request: httpx.Request) -> httpx.Response:
        captured["url"] = str(request.url)
        captured["auth"] = request.headers.get("authorization")
        body = json.loads(request.content)
        captured["body"] = body
        return httpx.Response(200, json={
            "choices": [{"message": {
                "role": "assistant",
                "content": "",
                "tool_calls": [{
                    "id": "call_1",
                    "type": "function",
                    "function": {
                        "name": "create_task",
                        "arguments": json.dumps({
                            "title": "AI 写任务", "category": "study", "focusDate": today_key()
                        }, ensure_ascii=False),
                    },
                }],
            }}]
        })

    from app.llm import call_llm as real_call_llm

    async def fake_call_llm(messages, settings=None, tools=None, client=None):
        return await real_call_llm(
            messages,
            settings,
            tools,
            httpx.AsyncClient(transport=httpx.MockTransport(handler)),
        )

    monkeypatch.setattr("app.routers.chat.get_settings", lambda: _fake_settings())
    monkeypatch.setattr("app.llm.call_llm", fake_call_llm)

    async def scenario():
        async with api_client_with_factory() as (client, factory):
            resp = await client.post("/api/chat", json={"content": "帮我加个学习任务：AI 写任务"})
            assert resp.status_code == 201
            assert resp.headers["X-Chat-Engine"] == "llm"
            assert captured["url"] == "https://llm.example.com/v1/chat/completions"
            assert captured["auth"] == "Bearer sk-test-not-real"
            assert captured["body"]["model"] == "fake-chat"
            assert len(captured["body"]["tools"]) == 13
            assert "delete_entity" not in {t["function"]["name"] for t in captured["body"]["tools"]}
            action = resp.json()["assistantMessage"]["actions"][0]
            assert action["type"] == "create_task" and action["undo"]["method"] == "DELETE"
            async with factory() as session:
                tasks = (await session.scalars(select(Task))).all()
                assert len(tasks) == 1 and tasks[0].title == "AI 写任务"
    run_api_test(scenario())


def test_llm_l2_gate_and_l3_block(monkeypatch):
    calls = {"count": 0}
    state = {"target_id": None}

    async def fake_call_llm(messages, settings=None, tools=None, client=None):
        calls["count"] += 1
        return {
            "content": "",
            "tool_calls": [{
                "name": "reschedule_task",
                "arguments": {"taskId": state["target_id"], "focusDate": "2026-12-30"},
            }],
        }

    monkeypatch.setattr("app.routers.chat.get_settings", lambda: _fake_settings())
    monkeypatch.setattr("app.llm.call_llm", fake_call_llm)

    async def scenario():
        async with api_client_with_factory() as (client, factory):
            created = (await client.post("/api/tasks", json={
                "title": "AI 改期", "focusDate": today_key()
            })).json()
            state["target_id"] = created["id"]

            resp = await client.post("/api/chat", json={"content": "把 AI 改期挪到 12 月 30 日"})
            assert resp.status_code == 201
            assert resp.headers["X-Chat-Engine"] == "llm"
            body = resp.json()
            sid = body["session"]["id"]
            assert body["pendingAction"] is not None
            assert body["pendingAction"]["command"]["source"] == "chat"
            assert body["assistantMessage"]["riskLevel"] == "L2"
            async with factory() as session:
                task = await session.scalar(select(Task).where(Task.id == state["target_id"]))
                assert task.focus_date == today_key()  # 确认前不改库

            # 确定性闸门：确认时不应再请求模型
            confirm = await client.post("/api/chat", json={"content": "确认执行", "sessionId": sid})
            assert confirm.status_code == 201
            assert confirm.headers["X-Chat-Engine"] == "llm"
            assert calls["count"] == 1
            assert confirm.json()["assistantMessage"]["actions"][0]["type"] == "done_task"
            async with factory() as session:
                task = await session.scalar(select(Task).where(Task.id == state["target_id"]))
                assert task.focus_date == "2026-12-30"

            # 确定性 L3 拦截
            delete = await client.post("/api/chat", json={"content": "删掉 AI 改期这个任务", "sessionId": sid})
            assert delete.status_code == 201
            assert delete.json()["assistantMessage"]["riskLevel"] == "L3"
            assert calls["count"] == 1
    run_api_test(scenario())


def test_llm_read_only_and_fallback(monkeypatch):
    async def fake_text(messages, settings=None, tools=None, client=None):
        return {"content": "今天一切正常。", "tool_calls": []}

    async def fake_delete_call(messages, settings=None, tools=None, client=None):
        return {"content": "", "tool_calls": [{
            "name": "delete_entity",
            "arguments": {"entityType": "task", "entityId": "x"},
        }]}

    async def fake_error(messages, settings=None, tools=None, client=None):
        raise RuntimeError("模拟模型超时")

    monkeypatch.setattr("app.routers.chat.get_settings", lambda: _fake_settings())

    async def scenario():
        async with api_client_with_factory() as (client, _):
            monkeypatch.setattr("app.llm.call_llm", fake_text)
            read = await client.post("/api/chat", json={"content": "今天怎么样？"})
            assert read.headers["X-Chat-Engine"] == "llm"
            assert read.json()["assistantMessage"]["riskLevel"] == "L0"
            assert read.json().get("actions") is None

            monkeypatch.setattr("app.llm.call_llm", fake_delete_call)
            blocked = await client.post("/api/chat", json={"content": "清掉所有任务"})
            assert blocked.json()["assistantMessage"]["riskLevel"] == "L3"

            monkeypatch.setattr("app.llm.call_llm", fake_error)
            fallback = await client.post("/api/chat", json={"content": "加个学习任务：降级兜底"})
            assert fallback.status_code == 201
            assert fallback.headers["X-Chat-Engine"] == "rules-fallback"
            assert fallback.json()["assistantMessage"]["actions"][0]["type"] == "create_task"
    run_api_test(scenario())
