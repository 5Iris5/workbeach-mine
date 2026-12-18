export function formatDate(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value)
  if (Number.isNaN(date.getTime())) return ''
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

export interface WeekDay {
  key: string
  weekdayLabel: string
  day: number
  isToday: boolean
}

const WEEKDAY_LABELS = ['日', '一', '二', '三', '四', '五', '六']

export function getWeekDays(base = new Date()): WeekDay[] {
  const monday = new Date(base.getFullYear(), base.getMonth(), base.getDate())
  const dayOfWeek = monday.getDay()
  const offset = dayOfWeek === 0 ? -6 : 1 - dayOfWeek
  monday.setDate(monday.getDate() + offset)

  const todayKey = formatDate(new Date())
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date(monday)
    date.setDate(monday.getDate() + index)
    return {
      key: formatDate(date),
      weekdayLabel: WEEKDAY_LABELS[date.getDay()],
      day: date.getDate(),
      isToday: formatDate(date) === todayKey,
    }
  })
}

export function formatTime(date = new Date()): string {
  const hours = String(date.getHours()).padStart(2, '0')
  const minutes = String(date.getMinutes()).padStart(2, '0')
  return `${hours}:${minutes}`
}

export interface DateRange {
  from: string
  to: string
}

function parseDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function addDays(date: Date, days: number): Date {
  const next = new Date(date)
  next.setDate(next.getDate() + days)
  return next
}

/** 周期范围：日=当天；周=周一至周日（ISO）；月=1号至月末 */
export function periodRange(date: string, period: 'day' | 'week' | 'month'): DateRange {
  const base = parseDayKey(date)
  if (period === 'day') return { from: date, to: date }
  if (period === 'week') {
    const weekday = base.getDay()
    const offset = weekday === 0 ? -6 : 1 - weekday
    const monday = addDays(base, offset)
    return { from: formatDate(monday), to: formatDate(addDays(monday, 6)) }
  }
  const first = new Date(base.getFullYear(), base.getMonth(), 1)
  const last = new Date(base.getFullYear(), base.getMonth() + 1, 0)
  return { from: formatDate(first), to: formatDate(last) }
}

export type CheckInSlot = 'morning' | 'afternoon' | 'evening'

/** 完成番茄按开始时刻落点派生三段打卡；6-12 上午 / 12-18 下午 / 18-6 晚上 */
export function slotOf(iso: string): CheckInSlot | null {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const hour = date.getHours()
  if (hour >= 6 && hour < 12) return 'morning'
  if (hour >= 12 && hour < 18) return 'afternoon'
  return 'evening'
}

/** 从已完成番茄的开始时刻列表派生三段打卡状态 */
export function deriveCheckInSlots(startTimes: string[]) {
  const slots = { morning: false, afternoon: false, evening: false }
  for (const time of startTimes) {
    const slot = slotOf(time)
    if (slot) slots[slot] = true
  }
  return slots
}

/** 连续完成天数：从锚点日向前数，遇到无完成记录的那天停止；未来日期返回 0 */
export function streakDays(dates: string[], anchor: string): number {
  if (new Set(dates).has(anchor) === false) return 0
  let count = 0
  let cursor = parseDayKey(anchor)
  const present = new Set(dates)
  while (present.has(formatDate(cursor))) {
    count += 1
    cursor = addDays(cursor, -1)
  }
  return count
}

/** shiftDate 供日期选择器前后翻天使用 */
export function shiftDate(date: string, days: number): string {
  return formatDate(addDays(parseDayKey(date), days))
}

/** 自然周（周一为起点）键 YYYY-MM-DD，周一 00:00 自动切换；用于「一周只允许修改一次」 */
export function weekStartKey(date: string | Date = new Date()): string {
  const base = typeof date === 'string' ? parseDayKey(date) : date
  const weekday = base.getDay()
  const monday = addDays(base, weekday === 0 ? -6 : 1 - weekday)
  return formatDate(monday)
}

