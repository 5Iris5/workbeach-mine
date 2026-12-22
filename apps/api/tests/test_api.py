from datetime import datetime, timedelta, timezone

from conftest import api_client, run_api_test

DAY = "2026-12-22"


def test_defaults_self_heal():
    async def _run():
        async with api_client() as client:
            settings = (await client.get("/api/settings")).json()
            assert settings["offWorkTime"] == "18:00"
            assert len((await client.get("/api/habits?domain=health")).json()) == 8
            goal = (await client.get("/api/health-goals")).json()
            assert goal["sleepTime"] == "23:30"
            topics = (await client.get("/api/focus-topics")).json()
            assert [t["id"] for t in topics] == ["other"]
            assert topics[0]["builtIn"] is True

    run_api_test(_run())


def test_task_crud_and_server_user_id():
    async def _run():
        async with api_client() as client:
            resp = await client.post(
                "/api/tasks",
                json={"title": "写周报", "category": "work", "focusDate": DAY, "userId": "hacker"},
            )
            assert resp.status_code == 201
            task = resp.json()
            assert task["userId"] == "local-user"
            assert task["status"] == "todo"

            filtered = (await client.get(f"/api/tasks?focusDate={DAY}&categories=work")).json()
            assert [item["id"] for item in filtered] == [task["id"]]

            patched = await client.patch(f"/api/tasks/{task['id']}", json={"status": "done"})
            assert patched.json()["status"] == "done"

            assert (await client.delete(f"/api/tasks/{task['id']}")).status_code == 204
            assert (await client.get("/api/tasks")).json() == []

    run_api_test(_run())


def test_schedule_mood_note_and_settings():
    async def _run():
        async with api_client() as client:
            schedule = (await client.post(
                "/api/schedules", json={"title": "晨会", "date": DAY, "startTime": "09:30"}
            )).json()
            assert (await client.get(f"/api/schedules?date={DAY}")).json()[0]["id"] == schedule["id"]
            assert (await client.patch(f"/api/schedules/{schedule['id']}", json={"done": True})).json()["done"]

            assert (await client.get(f"/api/moods?date={DAY}")).json() is None
            mood = (await client.put(f"/api/moods/{DAY}", json={"mood": "laugh"})).json()
            assert mood["mood"] == "laugh"
            assert (await client.put(f"/api/moods/{DAY}", json={"mood": "meh"})).json()["id"] == mood["id"]
            assert (await client.get(f"/api/moods?date={DAY}")).json()["mood"] == "meh"

            note = (await client.post("/api/notes", json={"content": "灵感", "tags": ["a", "a"]})).json()
            assert note["tags"] == ["a"]
            assert (await client.get("/api/notes?q=灵感&limit=5")).json()[0]["id"] == note["id"]
            assert (await client.patch(f"/api/notes/{note['id']}", json={"pinned": True})).json()["pinned"]
            assert (await client.get("/api/notes?limit=10")).json()[0]["pinned"] is True

            assert (await client.patch("/api/settings", json={"offWorkTime": "19:30"})).json()["offWorkTime"] == "19:30"

    run_api_test(_run())


def test_health_checkin_and_weekly_sleep_lock():
    async def _run():
        async with api_client() as client:
            payload = {"habitId": "health-water", "date": DAY, "done": True, "waterMl": 600}
            first = await client.post("/api/habit-check-ins", json=payload)
            assert first.status_code == 201
            second = await client.post("/api/habit-check-ins", json={**payload, "waterMl": 900, "reason": None})
            assert second.status_code == 200
            assert second.json()["id"] == first.json()["id"]
            assert second.json()["waterMl"] == 900
            assert len((await client.get(f"/api/habit-check-ins?from={DAY}&to={DAY}")).json()) == 1

            assert (await client.patch("/api/health-goals", json={"sleepTime": "22:30"})).status_code == 200
            assert (await client.patch("/api/health-goals", json={"sleepTime": "23:00"})).status_code == 409

    run_api_test(_run())


def test_focus_summary_and_topic_reassign():
    async def _run():
        async with api_client() as client:
            topic = (await client.post("/api/focus-topics", json={"name": "论文"})).json()
            started = datetime(2026, 12, 22, 2, 0, tzinfo=timezone.utc)
            ended = started + timedelta(minutes=25)
            session = (await client.post("/api/focus-sessions", json={
                "topicId": topic["id"],
                "durationMinutes": 25,
                "durationMode": "default",
                "startedAt": started.isoformat(),
                "endedAt": ended.isoformat(),
            })).json()
            assert session["minutes"] == 25
            assert session["topicName"] == "论文"

            summary = (await client.get(f"/api/focus-sessions/summary?date={DAY}")).json()
            assert summary["totalMinutes"] == 25
            assert summary["sessionCount"] == 1
            assert summary["checkInSlots"]["morning"] is True
            assert summary["streakDays"] == 1

            assert (await client.delete("/api/focus-topics/other")).status_code == 400
            assert (await client.delete(f"/api/focus-topics/{topic['id']}")).status_code == 204
            updated = (await client.get("/api/focus-sessions")).json()["items"][0]
            assert updated["topicId"] == "other"
            assert updated["topicName"] == "其他"

    run_api_test(_run())


def test_focus_goals_upsert():
    async def _run():
        async with api_client() as client:
            assert (await client.get("/api/focus-goals")).json() == []
            assert (await client.get(f"/api/focus-goals?date={DAY}")).json() is None

            first = await client.put(
                f"/api/focus-goals/{DAY}",
                json={"targetMinutes": 120.6, "userId": "hacker"},
            )
            assert first.status_code == 200
            goal = first.json()
            assert goal["date"] == DAY
            assert goal["targetMinutes"] == 121
            assert goal["userId"] == "local-user"

            second = await client.put(f"/api/focus-goals/{DAY}", json={"targetMinutes": -5})
            assert second.status_code == 200
            assert second.json()["id"] == goal["id"]
            assert second.json()["targetMinutes"] == 0

            assert (await client.get(f"/api/focus-goals?date={DAY}")).json()["targetMinutes"] == 0
            assert (await client.get("/api/focus-goals")).json()[0]["id"] == goal["id"]

    run_api_test(_run())


def test_focus_module_list_summary_and_cycle_tasks():
    async def _run():
        async with api_client() as client:
            topic = (await client.post("/api/focus-topics", json={"name": "阅读"})).json()
            patched_topic = await client.patch(
                f"/api/focus-topics/{topic['id']}",
                json={"name": "深度阅读", "color": "#a786db", "sortOrder": 2},
            )
            assert patched_topic.json()["name"] == "深度阅读"
            assert patched_topic.json()["color"] == "#a786db"

            morning = datetime(2026, 12, 22, 2, 0, tzinfo=timezone.utc)  # 北京 10:00
            afternoon = datetime(2026, 12, 22, 7, 0, tzinfo=timezone.utc)  # 北京 15:00
            completed = (await client.post("/api/focus-sessions", json={
                "topicId": topic["id"],
                "durationMinutes": 25,
                "durationMode": "default",
                "startedAt": morning.isoformat(),
                "endedAt": (morning + timedelta(minutes=25)).isoformat(),
                "status": "completed",
            })).json()
            abandoned = (await client.post("/api/focus-sessions", json={
                "topicId": topic["id"],
                "durationMinutes": 25,
                "durationMode": "custom",
                "startedAt": afternoon.isoformat(),
                "endedAt": (afternoon + timedelta(minutes=12)).isoformat(),
                "status": "abandoned",
            })).json()
            assert completed["minutes"] == 25
            assert abandoned["minutes"] == 0
            assert abandoned["elapsedMinutes"] == 12
            assert abandoned["date"] == DAY

            listing = (await client.get(
                f"/api/focus-sessions?from={DAY}&to={DAY}&status=abandoned&topicId={topic['id']}&page=1&pageSize=10"
            )).json()
            assert listing["total"] == 1
            assert listing["items"][0]["id"] == abandoned["id"]

            summary = (await client.get(
                f"/api/focus-sessions/summary?date={DAY}&period=day&topicId={topic['id']}"
            )).json()
            assert summary["totalMinutes"] == 25
            assert summary["sessionCount"] == 1
            assert summary["abandonedCount"] == 1
            assert summary["byTopic"][0]["topicName"] == "深度阅读"
            assert summary["checkInSlots"] == {
                "morning": True,
                "afternoon": False,
                "evening": False,
            }
            assert summary["streakDays"] == 1

            weekly = (await client.get(f"/api/focus-sessions/summary?date={DAY}&period=week")).json()
            assert weekly["from"] == "2026-12-21"
            assert weekly["to"] == "2026-12-27"
            assert weekly["totalMinutes"] == 25

            goal = (await client.put(f"/api/focus-goals/{DAY}", json={"targetMinutes": 50})).json()
            assert goal["targetMinutes"] == 50

            task = (await client.post("/api/tasks", json={
                "title": "本周读完一章",
                "category": "study",
                "cycle": "week",
                "focusDate": DAY,
            })).json()
            cycle_items = (await client.get(
                f"/api/tasks?cycle=week&categories=study&from=2026-12-21&to=2026-12-27"
            )).json()
            assert [item["id"] for item in cycle_items] == [task["id"]]
            assert (await client.get(f"/api/tasks?cycle=day&categories=study")).json() == []

    run_api_test(_run())


def test_health_habits_order_checkin_fields_and_goal_null_clear():
    async def _run():
        async with api_client() as client:
            habits = (await client.get("/api/habits?domain=health")).json()
            assert len(habits) == 8
            assert [h["sortOrder"] for h in habits] == sorted(h["sortOrder"] for h in habits)
            assert [h["id"] for h in habits][0] == "health-sleep"

            water = await client.post("/api/habit-check-ins", json={
                "habitId": "health-water", "date": DAY, "done": True, "waterMl": 600.6,
            })
            assert water.status_code == 201
            assert water.json()["waterMl"] == 601

            items = await client.post("/api/habit-check-ins", json={
                "habitId": "health-skincare", "date": DAY, "done": True,
                "selectedItems": ["洁面", "保湿"], "reason": "备注",
            })
            assert items.json()["selectedItems"] == ["洁面", "保湿"]
            cleared = await client.post("/api/habit-check-ins", json={
                "habitId": "health-skincare", "date": DAY, "done": False,
                "selectedItems": None, "reason": None,
            })
            assert cleared.status_code == 200
            assert cleared.json()["id"] == items.json()["id"]
            assert cleared.json().get("selectedItems") is None
            assert cleared.json().get("reason") is None

            updated = (await client.patch("/api/health-goals", json={
                "waterTargetMl": 1500.4,
                "startWeightKg": 60.5,
                "targetWeightKg": 55,
                "exerciseWeightKg": 61.2,
            })).json()
            assert updated["waterTargetMl"] == 1500
            assert updated["startWeightKg"] == 60.5
            assert updated["targetWeightKg"] == 55
            assert updated["exerciseWeightKg"] == 61.2

            # 显式 null 清空体重目标，同时修改非早睡字段不受周锁影响
            cleared_goal = await client.patch("/api/health-goals", json={
                "startWeightKg": None,
                "targetWeightKg": None,
                "exerciseWeightKg": None,
                "wakeTime": "08:30",
            })
            assert cleared_goal.status_code == 200
            assert cleared_goal.json().get("startWeightKg") is None
            assert cleared_goal.json().get("targetWeightKg") is None
            assert cleared_goal.json().get("exerciseWeightKg") is None
            assert cleared_goal.json()["wakeTime"] == "08:30"

    run_api_test(_run())


def test_calendar_annual_goals_and_anniversaries_crud():
    async def _run():
        async with api_client() as client:
            assert (await client.get("/api/annual-goals")).json() == []
            assert (await client.get("/api/anniversaries")).json() == []

            blocks = [
                {"id": "b1", "type": "check", "text": "读完 12 本书", "checked": True},
                {"id": "b2", "type": "text", "text": "标签"},
                {"id": "b3", "type": "check", "text": "补充项"},
            ]
            created = await client.post(
                "/api/annual-goals",
                json={"year": 2026, "blocks": blocks, "userId": "spoofed"},
            )
            assert created.status_code == 201
            doc = created.json()
            assert doc["userId"] == "local-user"
            assert doc["year"] == 2026
            assert doc["blocks"] == blocks

            # 同年份再次 POST 覆盖内容，不新增文档
            replaced = await client.post(
                "/api/annual-goals",
                json={"year": 2026, "blocks": [blocks[0]]},
            )
            assert replaced.status_code == 200
            assert replaced.json()["id"] == doc["id"]
            assert replaced.json()["blocks"] == [blocks[0]]

            other = (await client.post("/api/annual-goals", json={"year": 2027})).json()
            assert len((await client.get("/api/annual-goals")).json()) == 2
            assert [item["year"] for item in (await client.get("/api/annual-goals?year=2027")).json()] == [2027]

            patched = await client.patch(
                f"/api/annual-goals/{doc['id']}", json={"blocks": blocks}
            )
            assert patched.status_code == 200
            assert patched.json()["blocks"] == blocks
            assert (await client.delete(f"/api/annual-goals/{doc['id']}")).status_code == 204
            assert (await client.delete(f"/api/annual-goals/{doc['id']}")).status_code == 404
            assert [item["id"] for item in (await client.get("/api/annual-goals")).json()] == [other["id"]]

            bad = await client.post(
                "/api/anniversaries",
                json={"title": "  ", "date": "2026-12-25", "userId": "spoofed"},
            )
            assert bad.status_code == 400

            first = await client.post(
                "/api/anniversaries",
                json={
                    "title": "  妈妈生日  ",
                    "date": "1990-03-08",
                    "repeatYearly": True,
                    "note": "  记得买花  ",
                },
            )
            assert first.status_code == 201
            anniv = first.json()
            assert anniv["userId"] == "local-user"
            assert anniv["title"] == "妈妈生日"
            assert anniv["repeatYearly"] is True
            assert anniv["note"] == "记得买花"

            second = (await client.post(
                "/api/anniversaries",
                json={"title": "结婚纪念日", "date": "2025-01-02", "repeatYearly": False},
            )).json()
            assert [item["id"] for item in (await client.get("/api/anniversaries")).json()] == [
                anniv["id"], second["id"],
            ]

            updated = await client.patch(
                f"/api/anniversaries/{anniv['id']}",
                json={"title": "  ", "date": "1990-03-09", "note": None},
            )
            assert updated.status_code == 200
            assert updated.json()["title"] == "妈妈生日"
            assert updated.json()["date"] == "1990-03-09"
            assert updated.json().get("note") is None

            assert (await client.delete(f"/api/anniversaries/{anniv['id']}")).status_code == 204
            assert (await client.delete(f"/api/anniversaries/{anniv['id']}")).status_code == 404
            assert [item["id"] for item in (await client.get("/api/anniversaries")).json()] == [second["id"]]

    run_api_test(_run())


def test_life_cards_defaults_filtering_and_crud():
    async def _run():
        async with api_client() as client:
            initial = (await client.get("/api/life-cards")).json()
            assert len(initial) == 4
            assert initial[0]["title"] == "窗边的午后"
            assert all(item["userId"] == "local-user" for item in initial)

            bad = await client.post("/api/life-cards", json={"title": "  ", "content": "x"})
            assert bad.status_code == 400

            created = await client.post("/api/life-cards", json={
                "title": "  联调生活卡片  ",
                "date": "2026-12-20",
                "imageUrl": "/life-cover-1.svg",
                "tags": [" 旅行 ", "旅行", "记录"],
                "content": "<p>真库正文关键词</p>",
                "userId": "spoofed",
            })
            assert created.status_code == 201
            card = created.json()
            assert card["userId"] == "local-user"
            assert card["title"] == "联调生活卡片"
            assert card["tags"] == ["旅行", "记录"]

            detail = await client.get(f"/api/life-cards/{card['id']}")
            assert detail.status_code == 200
            assert detail.json()["content"] == "<p>真库正文关键词</p>"
            assert (await client.get("/api/life-cards/missing")).status_code == 404

            assert [item["id"] for item in (await client.get("/api/life-cards?date=2026-12-20")).json()] == [card["id"]]
            assert [item["id"] for item in (await client.get("/api/life-cards?tag=旅行")).json()] == [card["id"]]
            assert [item["id"] for item in (await client.get("/api/life-cards?q=正文关键词")).json()] == [card["id"]]
            assert [item["id"] for item in (await client.get("/api/life-cards?from=2026-12-20&to=2026-12-20")).json()] == [card["id"]]
            assert len((await client.get("/api/life-cards?limit=2")).json()) == 2

            patched = await client.patch(f"/api/life-cards/{card['id']}", json={
                "title": "  ",
                "imageUrl": None,
                "tags": [" 日记 ", "日记"],
                "content": "<p>更新后正文</p>",
            })
            assert patched.status_code == 200
            assert patched.json()["title"] == "联调生活卡片"
            assert patched.json().get("imageUrl") is None
            assert patched.json()["tags"] == ["日记"]
            assert patched.json()["content"] == "<p>更新后正文</p>"

            assert (await client.delete(f"/api/life-cards/{card['id']}")).status_code == 204
            assert (await client.delete(f"/api/life-cards/{card['id']}")).status_code == 404

            # 删空后不再复活初始示例
            for item in (await client.get("/api/life-cards")).json():
                assert (await client.delete(f"/api/life-cards/{item['id']}")).status_code == 204
            assert (await client.get("/api/life-cards")).json() == []

    run_api_test(_run())


def test_inspiration_notes_empty_start_filtering_and_crud():
    async def _run():
        from app.date_utils import today_key

        today = today_key()
        async with api_client() as client:
            # 灵感页初始真空态：不注入示例 Note
            assert (await client.get("/api/notes")).json() == []

            assert (await client.post("/api/notes", json={"content": "   "})).status_code == 400

            created = await client.post("/api/notes", json={
                "title": "  灵感标题  ",
                "content": "  真库灵感关键词  ",
                "imageUrl": "data:image/png;base64," + "A" * 4096,
                "tags": [" 想法 ", "想法", "记录"],
                "pinned": True,
                "userId": "spoofed",
            })
            assert created.status_code == 201
            note = created.json()
            assert note["userId"] == "local-user"
            assert note["title"] == "灵感标题"
            assert note["content"] == "真库灵感关键词"
            assert note["tags"] == ["想法", "记录"]
            assert note["imageUrl"].startswith("data:image/png;base64,")
            assert note["pinned"] is False
            assert note["createdAt"] and note["updatedAt"]

            second = (await client.post("/api/notes", json={"content": "另一条灵感"})).json()
            assert second["tags"] == []
            assert second.get("title") is None

            # 列表按 pinned 降序 + createdAt 降序
            assert [item["id"] for item in (await client.get("/api/notes")).json()] == [second["id"], note["id"]]

            assert [item["id"] for item in (await client.get("/api/notes?q=灵感关键词")).json()] == [note["id"]]
            assert [item["id"] for item in (await client.get("/api/notes?tag=想法")).json()] == [note["id"]]
            assert [item["id"] for item in (await client.get(f"/api/notes?date={today}")).json()] == [second["id"], note["id"]]
            assert [item["id"] for item in (await client.get(f"/api/notes?from={today}&to={today}&limit=1")).json()] == [second["id"]]
            assert (await client.get("/api/notes?tag=不存在的标签")).json() == []

            # 置顶后排序前移；空白正文保留原值；null 清空标题与图片
            pinned = await client.patch(f"/api/notes/{note['id']}", json={"pinned": True})
            assert pinned.json()["pinned"] is True
            assert [item["id"] for item in (await client.get("/api/notes")).json()] == [note["id"], second["id"]]

            patched = await client.patch(f"/api/notes/{note['id']}", json={
                "title": None,
                "content": "   ",
                "imageUrl": None,
                "tags": ["  新标签  ", "新标签"],
            })
            assert patched.status_code == 200
            assert patched.json().get("title") is None
            assert patched.json()["content"] == "真库灵感关键词"
            assert patched.json().get("imageUrl") is None
            assert patched.json()["tags"] == ["新标签"]

            assert (await client.patch("/api/notes/missing", json={"pinned": True})).status_code == 404
            assert (await client.delete(f"/api/notes/{note['id']}")).status_code == 204
            assert (await client.delete(f"/api/notes/{note['id']}")).status_code == 404
            assert [item["id"] for item in (await client.get("/api/notes")).json()] == [second["id"]]

    run_api_test(_run())
