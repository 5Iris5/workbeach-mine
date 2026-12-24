from conftest import api_client, run_api_test

WEEK = "2026-12-23"  # 周三，所在周 2026-12-21 ~ 2026-12-27


def test_review_range_validation_and_empty_shape():
    async def _run():
        async with api_client() as client:
            assert (await client.get("/api/review/overview?date=2026/12/23")).status_code == 400
            assert (await client.get("/api/review/overview?period=custom")).status_code == 400
            assert (
                await client.get(
                    "/api/review/overview?period=custom&from=2026-12-25&to=2026-12-20"
                )
            ).status_code == 400
            assert (await client.get("/api/review/heatmap?year=1800")).status_code == 400

            overview = (await client.get(f"/api/review/overview?date={WEEK}")).json()
            assert overview["range"]["from"] == "2026-12-21"
            assert overview["range"]["to"] == "2026-12-27"
            assert overview["range"]["previousFrom"] == "2026-12-14"
            assert overview["range"]["previousTo"] == "2026-12-20"
            assert [card["key"] for card in overview["cards"]] == [
                "focusMinutes", "taskRate", "healthRate", "moodDays", "noteCount", "activeDays"
            ]
            assert all(card["previous"] is None and card["diff"] is None for card in overview["cards"])

            focus = (await client.get(f"/api/review/focus?date={WEEK}")).json()
            assert len(focus["byDate"]) == 7
            assert focus["byTopic"] == []
            assert [s["slot"] for s in focus["bySlot"]] == ["morning", "afternoon", "evening"]

            health = (await client.get(f"/api/review/health?date={WEEK}")).json()
            assert health["totalDays"] == 7
            assert health["daysCovered"] == 0
            assert health["totalPossible"] == 56
            assert health["rate"] == 0
            assert len(health["byHabit"]) == 8
            assert all(h["days"] == 7 for h in health["byHabit"])
            assert [m["mood"] for m in health["moodDistribution"]] == [
                "laugh", "meh", "frown", "worried"
            ]
            year_health = (await client.get("/api/review/health?period=year&date=2026-06-15")).json()
            assert year_health["range"]["from"] == "2026-01-01"
            assert year_health["range"]["to"] == "2026-12-31"
            assert len(year_health["sleepSeries"]) == 365

            heatmap = (await client.get("/api/review/heatmap?year=2026")).json()
            assert len(heatmap["days"]) == 365
            assert heatmap["activeDays"] == 0
            assert heatmap["maxScore"] == 0

    run_api_test(_run())


def test_review_stats_aggregates_and_comparisons():
    async def _run():
        async with api_client() as client:
            # 上周一条已完成专注，用于环比基线
            await client.post("/api/focus-sessions", json={
                "topicId": "other", "durationMinutes": 25,
                "startedAt": "2026-12-15T09:00:00+08:00",
                "endedAt": "2026-12-15T09:25:00+08:00",
            })
            # 本周：25 分钟完成 + 一条放弃（不计时长）
            await client.post("/api/focus-sessions", json={
                "topicId": "other", "durationMinutes": 25,
                "startedAt": "2026-12-23T09:00:00+08:00",
                "endedAt": "2026-12-23T09:25:00+08:00",
            })
            await client.post("/api/focus-sessions", json={
                "topicId": "other", "durationMinutes": 25, "status": "abandoned",
                "startedAt": "2026-12-23T14:00:00+08:00",
                "endedAt": "2026-12-23T14:10:00+08:00",
            })
            # 任务：study done + work todo
            done_task = (await client.post("/api/tasks", json={
                "title": "复盘统计", "category": "study", "focusDate": "2026-12-23",
            })).json()
            await client.patch(f"/api/tasks/{done_task['id']}", json={"status": "done"})
            await client.post("/api/tasks", json={
                "title": "买服务器", "category": "work", "focusDate": "2026-12-24",
            })
            # 年度清单：标签行前的 2 项算分子分母，标签后不计
            await client.post("/api/annual-goals", json={
                "year": 2026,
                "blocks": [
                    {"id": "b1", "type": "check", "text": "读完一本书", "checked": True},
                    {"id": "b2", "type": "check", "text": "跑一次半马", "checked": False},
                    {"id": "b3", "type": "text", "text": "补充标签"},
                    {"id": "b4", "type": "check", "text": "不算的项", "checked": True},
                ],
            })
            # 健康打卡 + 未完成原因 + 心情 + 灵感
            await client.post("/api/habit-check-ins", json={
                "habitId": "health-footbath", "date": "2026-12-23", "done": True,
            })
            await client.post("/api/habit-check-ins", json={
                "habitId": "health-weigh", "date": "2026-12-23", "done": False,
                "weightKg": 65.2, "reason": "没来得及",
            })
            # 睡眠日 12-23：中午 12:00 为日界，23:30(12-22 晚) 入睡 + 07:00(12-23 晨) 起床
            await client.post("/api/habit-check-ins", json={
                "habitId": "health-sleep", "date": "2026-12-23", "done": True,
                "checkedInAt": "2026-12-22T23:30:00+08:00",
            })
            await client.post("/api/habit-check-ins", json={
                "habitId": "health-wake", "date": "2026-12-23", "done": True,
                "checkedInAt": "2026-12-23T07:00:00+08:00",
            })
            await client.put("/api/moods/2026-12-23", json={"mood": "laugh"})
            await client.post("/api/notes", json={"content": "灵感一条"})

            focus = (await client.get(f"/api/review/focus?date={WEEK}")).json()
            assert focus["totalMinutes"] == 25
            assert focus["sessionCount"] == 1
            assert focus["abandonedCount"] == 1
            assert focus["streakDays"] >= 1
            assert focus["byTopic"][0]["minutes"] == 25
            assert focus["bySlot"][0]["minutes"] == 25  # morning
            assert focus["bySlot"][1]["count"] == 0

            tasks = (await client.get(f"/api/review/tasks?date={WEEK}")).json()
            assert tasks["done"] == 1 and tasks["total"] == 2 and tasks["rate"] == 50.0
            assert tasks["byCategory"][0]["rate"] == 100.0
            assert tasks["byCategory"][1]["rate"] == 0.0
            assert tasks["annualGoal"] == {
                "year": 2026, "done": 1, "total": 2, "rate": 50.0
            }

            health = (await client.get(f"/api/review/health?date={WEEK}")).json()
            assert health["totalDays"] == 7
            assert health["daysCovered"] == 1
            assert health["done"] == 3  # 泡脚 + 称重 + 早起(07:00 早于目标 09:00)
            assert health["totalPossible"] == 56  # 区间总天数 × 8，未打卡日按未完成计
            assert health["rate"] == 5.4
            assert [h["days"] for h in health["byHabit"]] == [7] * 8
            assert health["byHabit"][4]["rate"] == 14.3  # 泡脚 1/7
            assert health["reasons"] == [{"reason": "没来得及", "count": 1}]
            assert health["weightSeries"] == [{
                "date": "2026-12-23", "weightKg": 65.2, "afterExerciseWeightKg": None,
            }]
            assert len(health["sleepSeries"]) == 7
            assert health["sleepSeries"][2] == {
                "date": "2026-12-23", "hours": 7.5,
                "sleepTime": "23:30", "wakeTime": "07:00",
            }
            assert health["sleepSeries"][3] == {
                "date": "2026-12-24", "hours": None,
                "sleepTime": None, "wakeTime": None,
            }
            assert sum(item["count"] for item in health["moodDistribution"]) == 1
            assert [item["percent"] for item in health["moodDistribution"]] == [100.0, 0.0, 0.0, 0.0]

            overview = (await client.get(f"/api/review/overview?date={WEEK}")).json()
            by_key = {card["key"]: card for card in overview["cards"]}
            assert by_key["focusMinutes"]["value"] == 25
            assert by_key["focusMinutes"]["previous"] == 25
            assert by_key["focusMinutes"]["diff"] == 0
            assert by_key["taskRate"]["value"] == 50.0
            assert by_key["taskRate"]["isRate"] is True
            assert by_key["noteCount"]["value"] == 1

            heatmap = (await client.get("/api/review/heatmap?year=2026")).json()
            day = next(item for item in heatmap["days"] if item["date"] == "2026-12-23")
            assert day["focusMinutes"] == 25
            assert day["tasksDone"] == 1
            assert day["healthDone"] == 3
            assert day["hasMood"] is True
            assert day["level"] >= 2
            assert heatmap["activeDays"] == 2  # 本周 12-23 + 上周基线 12-15

    run_api_test(_run())


def test_exercise_check_in_and_dual_weight_series():
    async def _run():
        async with api_client() as client:
            saved = (await client.post("/api/habit-check-ins", json={
                "habitId": "health-exercise", "date": "2026-12-23", "done": True,
                "exerciseTypes": ["跑步", "游泳"], "exerciseMinutes": 35,
                "afterExerciseWeightKg": 64.8,
            })).json()
            assert saved["exerciseTypes"] == ["跑步", "游泳"]
            assert saved["exerciseMinutes"] == 35
            assert saved["afterExerciseWeightKg"] == 64.8

            await client.post("/api/habit-check-ins", json={
                "habitId": "health-weigh", "date": "2026-12-23", "done": True,
                "weightKg": 65.2,
            })
            health = (await client.get(f"/api/review/health?date={WEEK}")).json()
            assert health["weightSeries"] == [{
                "date": "2026-12-23", "weightKg": 65.2, "afterExerciseWeightKg": 64.8,
            }]
            assert health["byHabit"][6] == {
                "habitId": "health-exercise", "name": "运动",
                "done": 1, "days": 7, "rate": 14.3,
            }
            assert health["done"] == 2  # 称重 + 运动

    run_api_test(_run())
