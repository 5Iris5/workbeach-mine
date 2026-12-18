/**
 * 内置节假日静态表（按年更新）。
 * 数据依据国务院办公厅 2026 年节假日安排通知。
 * 后续后端阶段可替换为服务端数据源。
 */
interface HolidayYear {
  holidays: string[]
  extraWorkdays: string[]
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

export const holidayCalendar: Record<number, HolidayYear> = {
  2026: {
    holidays: [
      ...range('2026-01-01', '2026-01-03'),
      ...range('2026-02-15', '2026-02-23'),
      ...range('2026-04-04', '2026-04-06'),
      ...range('2026-05-01', '2026-05-05'),
      ...range('2026-06-19', '2026-06-21'),
      ...range('2026-09-25', '2026-09-27'),
      ...range('2026-10-01', '2026-10-07'),
    ],
    extraWorkdays: [
      '2026-01-04',
      '2026-02-14',
      '2026-02-28',
      '2026-05-09',
      '2026-09-20',
      '2026-10-10',
    ],
  },
}

export function isWorkday(date: Date): boolean {
  const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`
  const calendar = holidayCalendar[date.getFullYear()]
  if (!calendar) return date.getDay() >= 1 && date.getDay() <= 5
  if (calendar.holidays.includes(key)) return false
  if (calendar.extraWorkdays.includes(key)) return true
  return date.getDay() >= 1 && date.getDay() <= 5
}
