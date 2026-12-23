import json

from sqlalchemy import select

from app.date_utils import today_key
from app.mcp_server import handle_line, handle_request, list_changed_notification, serve
from app.models import PendingAction, Task
from tests.conftest import api_client_with_factory, run_api_test, sqlite_factory


def test_mcp_handshake_and_tools_list():
    async def scenario():
        async with sqlite_factory() as factory:
            init = await handle_request({"jsonrpc": "2.0", "id": 1, "method": "initialize"}, factory)
            assert init["result"]["serverInfo"]["name"] == "one-day-mcp"
            assert init["result"]["capabilities"]["tools"]["listChanged"] is True
            assert await handle_request({
                "jsonrpc": "2.0", "method": "notifications/initialized"
            }, factory) is None
            assert (await handle_request({"jsonrpc": "2.0", "id": 2, "method": "ping"}, factory))["result"] == {}
            listed = await handle_request({"jsonrpc": "2.0", "id": 3, "method": "tools/list"}, factory)
            tools = listed["result"]["tools"]
            assert len(tools) == 13
            assert "delete_entity" not in {t["name"] for t in tools}
            assert all("inputSchema" in t and "description" in t for t in tools)
            unknown = await handle_request({"jsonrpc": "2.0", "id": 4, "method": "unknown/method"}, factory)
            assert unknown["error"]["code"] == -32601
            assert list_changed_notification()["method"] == "notifications/tools/list_changed"
    run_api_test(scenario())


def test_mcp_tool_call_read_write_and_gate():
    async def scenario():
        async with api_client_with_factory() as (client, factory):
            spoofed = await handle_request({
                "jsonrpc": "2.0", "id": 9, "method": "tools/call",
                "params": {
                    "name": "create_task",
                    "arguments": {"title": "MCP 任务", "userId": "spoofed"},
                },
            }, factory)
            assert "不支持的参数：userId" in spoofed["result"]["content"][0]["text"]

            created = await handle_request({
                "jsonrpc": "2.0", "id": 10, "method": "tools/call",
                "params": {
                    "name": "create_task",
                    "arguments": {"title": "MCP 任务", "category": "work", "focusDate": today_key()},
                },
            }, factory)
            assert created["result"]["isError"] is False
            action = created["result"]["structuredContent"]["actions"][0]
            assert action["type"] == "create_task"
            assert action["undo"]["method"] == "DELETE"
            assert "MCP 任务" in created["result"]["content"][0]["text"]

            async with factory() as session:
                tasks = (await session.scalars(select(Task))).all()
                assert len(tasks) == 1 and tasks[0].user_id == "local-user"
                task_id = tasks[0].id

            summary = await handle_request({
                "jsonrpc": "2.0", "id": 11, "method": "tools/call",
                "params": {"name": "get_daily_summary", "arguments": {}},
            }, factory)
            assert summary["result"]["structuredContent"]["dailySummary"]["tasksTotal"] == 1

            blocked = await handle_request({
                "jsonrpc": "2.0", "id": 12, "method": "tools/call",
                "params": {"name": "delete_entity", "arguments": {"entityType": "task", "entityId": task_id}},
            }, factory)
            assert blocked["result"]["isError"] is True

            pending_call = await handle_request({
                "jsonrpc": "2.0", "id": 13, "method": "tools/call",
                "params": {
                    "name": "reschedule_task",
                    "arguments": {"taskId": task_id, "focusDate": "2026-12-30"},
                },
            }, factory)
            pending = pending_call["result"]["structuredContent"]["pendingAction"]
            assert pending["preview"].startswith("「MCP 任务」")
            assert pending_call["result"]["structuredContent"]["actions"] == []

            async with factory() as session:
                stored = await session.scalar(select(PendingAction).where(PendingAction.id == pending["id"]))
                assert stored is not None and stored.command["source"] == "mcp"
                task = await session.scalar(select(Task).where(Task.id == task_id))
                assert task.focus_date == today_key()

            confirmed = await client.post(
                f"/api/chat/pending-actions/{pending['id']}/confirm", json={"confirm": True}
            )
            assert confirmed.status_code == 200
            async with factory() as session:
                task = await session.scalar(select(Task).where(Task.id == task_id))
                assert task.focus_date == "2026-12-30"
    run_api_test(scenario())


def test_mcp_stdio_framing():
    async def scenario():
        async with sqlite_factory() as factory:
            messages = [
                json.dumps({"jsonrpc": "2.0", "id": 1, "method": "initialize"}),
                json.dumps({"jsonrpc": "2.0", "method": "notifications/initialized"}),
                json.dumps({"jsonrpc": "2.0", "id": 2, "method": "tools/list"}),
                "{broken json",
                "",
            ]
            outputs: list[str] = []

            async def read_line():
                return messages.pop(0) if messages else ""

            await serve(read_line=read_line, write_line=outputs.append)
            assert len(outputs) == 3
            assert json.loads(outputs[0])["id"] == 1
            assert len(json.loads(outputs[1])["result"]["tools"]) == 13
            assert json.loads(outputs[2])["error"]["code"] == -32700
            assert await handle_line("not json", factory) is not None
    run_api_test(scenario())
