from conftest import api_client, run_api_test

DAY = "2026-12-22"


def test_mood_patch_delete_and_checkin_delete_undo_endpoints():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            assert (await client.patch(f"/api/moods/{today}", json={"mood": "laugh"})).status_code == 404
            assert (await client.delete(f"/api/moods/{today}")).status_code == 204

            created = await client.put(f"/api/moods/{today}", json={"mood": "laugh"})
            assert created.status_code == 200
            restored = await client.patch(f"/api/moods/{today}", json={"mood": "meh"})
            assert restored.status_code == 200
            assert restored.json()["mood"] == "meh"
            assert restored.json()["id"] == created.json()["id"]
            assert (await client.get(f"/api/moods?date={today}")).json()["mood"] == "meh"

            assert (await client.delete(f"/api/moods/{today}")).status_code == 204
            assert (await client.delete(f"/api/moods/{today}")).status_code == 204
            assert (await client.get(f"/api/moods?date={today}")).json() is None

            check_in = (await client.post("/api/habit-check-ins", json={
                "habitId": "health-water", "date": today, "done": True, "waterMl": 500,
            })).json()
            assert (await client.delete(f"/api/habit-check-ins/{check_in['id']}")).status_code == 204
            assert (await client.delete(f"/api/habit-check-ins/{check_in['id']}")).status_code == 204
            assert (await client.get(f"/api/habit-check-ins?from={today}&to={today}")).json() == []

    run_api_test(_run())


def test_daily_review_summary_aggregates_same_source():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            assert (await client.get("/api/review/daily?date=2026/12/22")).status_code == 400

            empty = (await client.get(f"/api/review/daily?date={DAY}")).json()
            assert empty["date"] == DAY
            assert empty["tasksDone"] == 0
            assert empty["tasksTotal"] == 0
            assert empty["healthTotal"] == 8
            assert empty["anniversaryTitles"] == []
            assert empty["sleep"]["mode"] == "none"

            await client.put(f"/api/moods/{today}", json={"mood": "laugh"})
            task = (await client.post("/api/tasks", json={
                "title": "写周报", "category": "work", "focusDate": today,
            })).json()
            await client.patch(f"/api/tasks/{task['id']}", json={"status": "done"})
            await client.post("/api/schedules", json={
                "title": "晨会", "date": today, "startTime": "09:30",
            })
            await client.post("/api/habit-check-ins", json={
                "habitId": "health-footbath", "date": today, "done": True,
            })
            await client.post("/api/notes", json={"content": "今天的灵感"})
            await client.post("/api/anniversaries", json={
                "title": "纪念日", "date": f"2020-{today[5:]}", "repeatYearly": True,
            })

            summary = (await client.get("/api/review/daily")).json()
            assert summary["date"] == today
            assert summary["mood"] == "laugh"
            assert summary["tasksDone"] == 1
            assert summary["tasksTotal"] == 1
            assert summary["scheduleCount"] == 1
            assert summary["healthDone"] == 1
            assert summary["healthTotal"] == 8
            assert summary["noteCount"] == 1
            assert summary["focusMinutes"] == 0
            assert "纪念日" in summary["anniversaryTitles"]

    run_api_test(_run())


def test_automation_definition_crud_and_runs():
    async def _run():
        async with api_client() as client:
            assert (await client.get("/api/automation")).json() == []
            assert (await client.get("/api/automation-runs")).json() == []

            bad = await client.post("/api/automation", json={"name": "  ", "schedule": "每天 08:00"})
            assert bad.status_code == 400

            created = await client.post("/api/automation", json={
                "name": " 每日日报 ",
                "schedule": "每天 08:00",
                "userId": "spoofed",
            })
            assert created.status_code == 201
            task = created.json()
            assert task["userId"] == "local-user"
            assert task["name"] == "每日日报"
            assert task["status"] == "active"
            assert task["trigger"] == {"type": "manual"}
            assert task["handler"] == "command"

            runs = (await client.get("/api/automation-runs")).json()
            assert len(runs) == 1
            assert runs[0]["taskId"] == task["id"]
            assert runs[0]["status"] == "done"
            assert runs[0]["startedAt"]

            assert [item["id"] for item in (await client.get("/api/automation")).json()] == [task["id"]]
            assert (await client.delete(f"/api/automation/{task['id']}")).status_code == 204
            assert (await client.delete(f"/api/automation/{task['id']}")).status_code == 204
            assert (await client.get("/api/automation")).json() == []

    run_api_test(_run())


def test_chat_sessions_and_write_then_complete_then_undo():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            assert (await client.post("/api/chat", json={"content": "  "})).status_code == 400
            assert (await client.get("/api/chat/messages")).status_code == 400

            session = (await client.post("/api/chat/sessions", json={})).json()
            assert session["title"] == "新对话"

            turn = await client.post("/api/chat", json={"sessionId": session["id"], "content": "加个学习任务：背单词"})
            assert turn.status_code == 201
            body = turn.json()
            assert body["session"]["id"] == session["id"]
            assert body["session"]["title"] == "加个学习任务：背单词"
            assert body["userMessage"]["role"] == "user"
            assistant = body["assistantMessage"]
            assert assistant["role"] == "assistant"
            assert assistant["riskLevel"] == "L1"
            action = assistant["actions"][0]
            assert action["type"] == "create_task"
            assert action["undo"]["method"] == "DELETE"
            assert action["undo"]["path"] == f"/api/tasks/{action['entityId']}"

            tasks = (await client.get(f"/api/tasks?focusDate={today}")).json()
            assert [item["title"] for item in tasks] == ["背单词"]

            # 承接上文勾选完成，撤销为 PATCH status=todo
            done = (await client.post("/api/chat", json={"sessionId": session["id"], "content": "完成了背单词"})).json()
            done_action = done["assistantMessage"]["actions"][0]
            assert done_action["type"] == "done_task"
            assert done_action["undo"]["method"] == "PATCH"
            assert done_action["undo"]["body"] == {"status": "todo"}
            assert (await client.get("/api/tasks")).json()[0]["status"] == "done"

            messages = (await client.get(f"/api/chat/messages?sessionId={session['id']}")).json()
            assert [item["role"] for item in messages] == ["user", "assistant", "user", "assistant"]

    run_api_test(_run())


def test_chat_l2_confirm_overwrite_mood_and_undo_with_restore():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            first = (await client.post("/api/chat", json={"content": "今天很开心"})).json()
            assert first["assistantMessage"]["riskLevel"] == "L1"
            assert (await client.get(f"/api/moods?date={today}")).json()["mood"] == "laugh"

            # L2 覆盖历史：返回待确认动作，此时不改库
            pending_turn = (await client.post("/api/chat", json={
                "sessionId": first["session"]["id"], "content": "今天有点焦虑",
            })).json()
            pending = pending_turn["pendingAction"]
            assert pending["status"] == "pending"
            assert "开心" in pending["preview"] and "焦虑" in pending["preview"]
            assert pending["command"]["type"] == "upsert_mood"
            assert pending_turn["assistantMessage"]["clarification"]["pendingActionId"] == pending["id"]
            assert (await client.get(f"/api/moods?date={today}")).json()["mood"] == "laugh"

            # 先取消：不改库，pending 状态置 canceled
            canceled = (await client.post("/api/chat", json={
                "sessionId": first["session"]["id"], "content": "取消",
            })).json()
            assert "取消" in canceled["assistantMessage"]["content"]
            assert (await client.get(f"/api/moods?date={today}")).json()["mood"] == "laugh"

            again = (await client.post("/api/chat", json={
                "sessionId": first["session"]["id"], "content": "今天有点焦虑",
            })).json()
            pending_id = again["pendingAction"]["id"]
            confirmed = (await client.post("/api/chat", json={
                "sessionId": first["session"]["id"], "content": "确认",
            })).json()
            action = confirmed["assistantMessage"]["actions"][0]
            assert action["type"] == "upsert_mood"
            assert action["undo"]["method"] == "PATCH"
            assert action["undo"]["path"] == f"/api/moods/{today}"
            assert action["undo"]["body"] == {"mood": "laugh"}
            assert (await client.get(f"/api/moods?date={today}")).json()["mood"] == "worried"

            # 执行撤销：PATCH 恢复原值
            restored = await client.patch(action["undo"]["path"], json=action["undo"]["body"])
            assert restored.status_code == 200
            assert restored.json()["mood"] == "laugh"

            assert pending_id
            assert (await client.delete(f"/api/chat/pending-actions/{pending_id}")).status_code == 204

    run_api_test(_run())


def test_chat_l3_delete_blocked_and_push_preview_and_automation():
    async def _run():
        async with api_client() as client:
            from app.date_utils import today_key

            today = today_key()
            task = (await client.post("/api/tasks", json={
                "title": "整理房间", "category": "study", "focusDate": today,
            })).json()
            blocked = (await client.post("/api/chat", json={"content": "删除任务 整理房间"})).json()
            assistant = blocked["assistantMessage"]
            assert assistant["riskLevel"] == "L3"
            assert assistant["clarification"]["reason"] == "blocked-delete"
            assert (await client.get("/api/tasks")).json()[0]["id"] == task["id"]

            push = (await client.post("/api/chat", json={"content": "推送今日日报"})).json()
            push_assistant = push["assistantMessage"]
            assert push_assistant["riskLevel"] == "L0"
            assert push_assistant["pushPreview"] is True
            assert push_assistant["dailySummary"]["date"]
            assert push_assistant["dailySummary"]["tasksTotal"] == 1

            auto = (await client.post("/api/chat", json={"content": "每天 8:00 推送今日日报"})).json()
            auto_action = auto["assistantMessage"]["actions"][0]
            assert auto_action["type"] == "create_automation"
            definitions = (await client.get("/api/automation")).json()
            assert len(definitions) == 1
            assert definitions[0]["id"] == auto_action["entityId"]
            assert definitions[0]["config"]["commandType"] == "get_daily_summary"

    run_api_test(_run())


def test_chat_clarification_missing_category_and_ambiguous_task():
    async def _run():
        async with api_client() as client:
            ask = (await client.post("/api/chat", json={"content": "加个任务：买菜"})).json()
            clarification = ask["assistantMessage"]["clarification"]
            assert clarification["reason"] == "missing-category"
            assert [o["value"] for o in clarification["options"]] == ["study", "work"]

            chosen = (await client.post("/api/chat", json={
                "sessionId": ask["session"]["id"], "content": "工作",
            })).json()
            assert chosen["assistantMessage"]["actions"][0]["type"] == "create_task"
            tasks = (await client.get("/api/tasks")).json()
            assert [t["title"] for t in tasks] == ["买菜"]
            assert tasks[0]["category"] == "work"

            # 两条同名主题任务 → 勾选时要求澄清
            await client.post("/api/tasks", json={"title": "读论文 第一章", "category": "study"})
            await client.post("/api/tasks", json={"title": "读论文 第二章", "category": "study"})
            ambiguous = (await client.post("/api/chat", json={"content": "完成了读论文"})).json()
            amb = ambiguous["assistantMessage"]["clarification"]
            assert amb["reason"] == "ambiguous-task"
            assert len(amb["options"]) == 2

            picked = (await client.post("/api/chat", json={
                "sessionId": ambiguous["session"]["id"], "content": amb["options"][0]["value"],
            })).json()
            done_action = picked["assistantMessage"]["actions"][0]
            assert done_action["type"] == "done_task"
            assert done_action["entityId"] == amb["options"][0]["value"]

    run_api_test(_run())


def test_chat_read_only_and_habit_and_note():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            note = (await client.post("/api/chat", json={"content": "记个灵感：周末去爬山"})).json()
            assert note["assistantMessage"]["actions"][0]["type"] == "create_note"
            assert (await client.get("/api/notes")).json()[0]["content"] == "周末去爬山"

            habit = (await client.post("/api/chat", json={"content": "喝水 800 毫升"})).json()
            habit_action = habit["assistantMessage"]["actions"][0]
            assert habit_action["type"] == "check_in_habit"
            assert habit_action["undo"]["path"] == f"/api/habit-check-ins/{habit_action['entityId']}"
            checkins = (await client.get(f"/api/habit-check-ins?from={today}&to={today}")).json()
            assert checkins[0]["waterMl"] == 800

            unknown = (await client.post("/api/chat", json={"content": "随便说点什么吧"})).json()
            assert unknown["assistantMessage"]["riskLevel"] == "L0"

    run_api_test(_run())


def test_chat_complete_all_today_tasks_by_category():
    async def _run():
        from datetime import date, timedelta

        from app.date_utils import today_key

        today = today_key()
        tomorrow = (date.fromisoformat(today) + timedelta(days=1)).isoformat()
        async with api_client() as client:
            session = (await client.post("/api/chat/sessions", json={})).json()
            sid = session["id"]

            async def make(title, category, cycle="day", focus_date=today):
                resp = await client.post("/api/tasks", json={
                    "title": title, "category": category, "cycle": cycle, "focusDate": focus_date,
                })
                assert resp.status_code == 201
                return resp.json()

            s1 = await make("今日学习一", "study")
            s2 = await make("今日学习二", "study")
            w1 = await make("今日工作一", "work")
            w2 = await make("明日工作", "work", focus_date=tomorrow)
            w3 = await make("本周工作", "work", cycle="week")

            ask = (await client.post("/api/chat", json={"sessionId": sid, "content": "今日任务都完成了吗？"})).json()
            assert ask["assistantMessage"].get("riskLevel") in (None, "L0")
            assert not ask["assistantMessage"].get("actions")

            done = (await client.post("/api/chat", json={"sessionId": sid, "content": "今日任务全部完成"})).json()
            am = done["assistantMessage"]
            assert am["riskLevel"] == "L1"
            assert {a["entityId"] for a in am["actions"]} == {s1["id"], s2["id"], w1["id"]}
            for action in am["actions"]:
                assert action["type"] == "done_task"
                assert action["undo"]["method"] == "PATCH"
                assert action["undo"]["body"] == {"status": "todo"}
            tasks = {item["id"]: item for item in (await client.get("/api/tasks")).json()}
            assert tasks[s1["id"]]["status"] == "done"
            assert tasks[w2["id"]]["status"] == "todo"
            assert tasks[w3["id"]]["status"] == "todo"

            undo = am["actions"][0]["undo"]
            assert (await client.patch(undo["path"], json=undo["body"])).status_code == 200

            s3 = await make("今日学习三", "study")
            w4 = await make("今日工作二", "work")
            study = (await client.post("/api/chat", json={"sessionId": sid, "content": "今日学习任务已完成"})).json()
            sam = study["assistantMessage"]
            assert sam["riskLevel"] == "L1"
            assert {a["entityId"] for a in sam["actions"]} == {s1["id"], s3["id"]}
            tasks = {item["id"]: item for item in (await client.get("/api/tasks")).json()}
            assert tasks[w4["id"]]["status"] == "todo"

            work = (await client.post("/api/chat", json={"sessionId": sid, "content": "今天工作任务全部完成"})).json()
            wam = work["assistantMessage"]
            assert wam["riskLevel"] == "L1"
            assert {a["entityId"] for a in wam["actions"]} == {w4["id"]}

            again = (await client.post("/api/chat", json={"sessionId": sid, "content": "今日任务已完成"})).json()
            assert again["assistantMessage"]["riskLevel"] == "L0"
            assert not again["assistantMessage"].get("actions")

    run_api_test(_run())
