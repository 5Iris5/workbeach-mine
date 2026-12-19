/**
 * 内置节假日静态表（按年更新）。
 * 数据依据国务院办公厅 2026 年节假日安排通知。
 * 后续后端阶段可替换为服务端数据源。
 */
export interface HolidayPeriod {
  name: string
  start: string
  end: string
}

interface HolidayYear {
  holidays: string[]
  extraWorkdays: string[]
  periods: HolidayPeriod[]
}

function range(from: string, to: string): string[] {
  const result: string[] = []
  const cursor = new Date(`${from}T00:00:00`)
  const end = new Date(`${to}T00:00:00`)
  while (cursor <= end) {
    const year = cursor.getFullYear()
    const month = String(cursor.getMonth() + 1).padStart(2, '0')
    const day = String(cursor.getDate()).padStart(2, '0')
    result.push(`${year}-${month}-${day}`)
    cursor.setDate(cursor.getDate() + 1)
  }
  return result
}

function buildYear(
  periods: HolidayPeriod[],
  extraWorkdays: string[],
): HolidayYear {
  return {
    periods,
    holidays: periods.flatMap((period) => range(period.start, period.end)),
    extraWorkdays,
  }
}

export const holidayCalendar: Record<number, HolidayYear> = {
  2026: buildYear(
    [
      { name: '元旦', start: '2026-01-01', end: '2026-01-03' },
      { name: '春节', start: '2026-02-15', end: '2026-02-23' },
      { name: '清明节', start: '2026-04-04', end: '2026-04-06' },
      { name: '劳动节', start: '2026-05-01', end: '2026-05-05' },
      { name: '端午节', start: '2026-06-19', end: '2026-06-21' },
      { name: '中秋节', start: '2026-09-25', end: '2026-09-27' },
      { name: '国庆节', start: '2026-10-01', end: '2026-10-07' },
    ],
    [
      '2026-01-04',
      '2026-02-14',
      '2026-02-28',
      '2026-05-09',
      '2026-09-20',
      '2026-10-10',
    ],
  ),
}

/** 当年已收录的法定假期名称与起止日期；未收录年份返回空数组 */
export function listHolidayPeriods(year: number): HolidayPeriod[] {
  return holidayCalendar[year]?.periods ?? []
}

/** 当年所有法定放假日期 */
export function holidayDatesOfYear(year: number): string[] {
  return holidayCalendar[year]?.holidays ?? []
}

export function isWorkday(date: Date): boolean {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const calendar = holidayCalendar[date.getFullYear()]
  if (!calendar) return date.getDay() >= 1 && date.getDay() <= 5
  if (calendar.holidays.includes(key)) return false
  if (calendar.extraWorkdays.includes(key)) return true
  return date.getDay() >= 1 && date.getDay() <= 5
}
