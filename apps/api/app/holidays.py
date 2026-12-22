"""内置法定节假日静态表，与前端 apps/web/src/lib/holidays.ts 保持同源口径。"""

from __future__ import annotations

# 依据国务院办公厅 2026 年节假日安排通知
HOLIDAY_PERIODS: dict[int, list[dict[str, str]]] = {
    2026: [
        {"name": "元旦", "start": "2026-01-01", "end": "2026-01-03"},
        {"name": "春节", "start": "2026-02-15", "end": "2026-02-23"},
        {"name": "清明节", "start": "2026-04-04", "end": "2026-04-06"},
        {"name": "劳动节", "start": "2026-05-01", "end": "2026-05-05"},
        {"name": "端午节", "start": "2026-06-19", "end": "2026-06-21"},
        {"name": "中秋节", "start": "2026-09-25", "end": "2026-09-27"},
        {"name": "国庆节", "start": "2026-10-01", "end": "2026-10-07"},
    ],
}


def holiday_on_date(date: str) -> dict[str, str] | None:
    try:
        year = int(date[:4])
    except ValueError:
        return None
    for period in HOLIDAY_PERIODS.get(year, []):
        if period["start"] <= date <= period["end"]:
            return period
    return None
