from sqlalchemy import select

from app.chat_engine import ChatEngine
from app.date_utils import today_key
from app.models import Task
from app.tool_registry import (
    TOOL_BY_NAME,
    TOOL_REGISTRY,
    ToolExecutor,
    list_chat_tools,
    openai_tools,
    validate_tool_args,
)
from tests.conftest import api_client_with_factory, run_api_test


def test_registry_contract_and_openai_tools():
    assert len(TOOL_REGISTRY) == 14
    exposed = list_chat_tools()
    assert len(exposed) == 13
    assert "delete_entity" not in {tool["name"] for tool in exposed}
    assert TOOL_BY_NAME["delete_entity"]["riskLevel"] == "L3"
    assert TOOL_BY_NAME["delete_entity"]["category"] == "chatBlocked"
    assert [tool["name"] for tool in exposed if tool["category"] == "confirmWrite"] == [
        "reschedule_schedule",
        "reschedule_task",
    ]
    tools = openai_tools()
    assert len(tools) == 13
    assert all(item["type"] == "function" for item in tools)
    assert tools[0]["function"]["parameters"]["additionalProperties"] is False


def test_validate_tool_args():
    payload, err = validate_tool_args("create_task", {"title": "写周报"})
    assert err is None and payload == {"title": "写周报"}
    assert validate_tool_args("create_task", {})[1] == "缺少必填参数：title"
    assert "不支持的参数" in validate_tool_args("create_task", {"title": "x", "foo": 1})[1]
    assert "只能取" in validate_tool_args("create_task", {"title": "x", "category": "life"})[1]
    assert validate_tool_args("delete_entity", {"entityType": "task", "entityId": "1"})[1]
    assert validate_tool_args("unknown_tool", {})[1]


def test_tool_executor_safe_write_and_read_isolation():
    async def scenario():
        async with api_client_with_factory() as (_, factory):
            async with factory() as session:
                executor = ToolExecutor(ChatEngine(session, "local-user"), source="mcp")
                reply = await executor.call_tool("create_task", {
                    "title": "MCP 写任务", "category": "work", "focusDate": today_key()
                })
                assert reply["riskLevel"] == "L1"
                assert reply["actions"][0]["undo"]["method"] == "DELETE"
                await session.commit()

                tasks = (await session.scalars(select(Task))).all()
                assert len(tasks) == 1 and tasks[0].title == "MCP 写任务"

                read = await executor.call_tool("query_summary", {"scope": "tasks", "period": "day"})
                assert read["riskLevel"] == "L0"
                assert "0/1" in read["content"]
                summary = await executor.call_tool("get_daily_summary", {})
                assert summary["dailySummary"]["tasksTotal"] == 1

                blocked = await executor.call_tool("delete_entity", {
                    "entityType": "task", "entityId": tasks[0].id
                })
                assert blocked["riskLevel"] == "L3"
                assert "L3" in blocked["content"]
                assert len((await session.scalars(select(Task))).all()) == 1
    run_api_test(scenario())


def test_tool_executor_l2_pending_and_confirm_endpoint():
    async def scenario():
        async with api_client_with_factory() as (client, factory):
            created = (await client.post("/api/tasks", json={
                "title": "改期测试", "focusDate": today_key()
            })).json()
            task_id = created["id"]
            target = "2026-12-30"

            async with factory() as session:
                executor = ToolExecutor(ChatEngine(session, "local-user"), source="mcp")
                reply = await executor.call_tool("reschedule_task", {
                    "taskId": task_id, "focusDate": target
                })
                assert reply["riskLevel"] == "L2"
                pending = reply["pendingAction"]
                assert pending.command["source"] == "mcp"
                assert "原值 → 新值" in pending.preview
                session.add(pending)
                await session.commit()
                pending_id = pending.id

            def find_task(items):
                return next(item for item in items if item["id"] == task_id)

            before = find_task((await client.get("/api/tasks")).json())
            assert before["focusDate"] == today_key()

            bad = await client.post(
                f"/api/chat/pending-actions/{pending_id}/confirm", json={"confirm": False}
            )
            assert bad.status_code == 400

            ok = await client.post(
                f"/api/chat/pending-actions/{pending_id}/confirm", json={"confirm": True}
            )
            assert ok.status_code == 200
            assert ok.json()["actions"][0]["undo"]["body"] == {"focusDate": today_key()}
            after = find_task((await client.get("/api/tasks")).json())
            assert after["focusDate"] == target

            again = await client.post(
                f"/api/chat/pending-actions/{pending_id}/confirm", json={"confirm": True}
            )
            assert again.status_code == 200
            assert "已失效" in again.json()["content"]
    run_api_test(scenario())


def test_tool_executor_ambiguous_and_schema_errors():
    async def scenario():
        async with api_client_with_factory() as (client, factory):
            await client.post("/api/tasks", json={"title": "同名的任务", "focusDate": today_key()})
            await client.post("/api/tasks", json={"title": "同名的任务", "focusDate": today_key()})
            async with factory() as session:
                executor = ToolExecutor(ChatEngine(session, "local-user"), source="mcp")
                ambiguous = await executor.call_tool("done_task", {"title": "同名"})
                assert ambiguous["clarification"]["reason"] == "ambiguous-task"
                assert len(ambiguous["clarification"]["options"]) == 2
                invalid = await executor.call_tool("create_task", {"title": 123})
                assert "类型应为 string" in invalid["content"]
    run_api_test(scenario())
