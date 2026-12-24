import {
  HEALTH_HABIT_ID,
  type AnnualGoalBlock,
  type Anniversary,
  type HabitCheckIn,
  type HealthGoal,
} from '@workbeach/shared'
import { formatTime } from '../../lib/date'
import type { HolidayPeriod } from '../../lib/holidays'

export interface DayParts {
  year: number
  month: number
  day: number
}

export function parseDayKey(key: string): DayParts {
  const [year, month, day] = key.split('-').map(Number)
  return { year, month, day }
}

export function toDayKey(year: number, month: number, day: number): string {
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
}

/** 两个 YYYY-MM-DD 之间的自然日差，按 UTC 午夜计算以避开夏令时 */
export function daysBetween(from: string, to: string): number {
  const a = parseDayKey(from)
  const b = parseDayKey(to)
  return Math.round(
    (Date.UTC(b.year, b.month - 1, b.day) -
      Date.UTC(a.year, a.month - 1, a.day)) /
      86_400_000,
  )
}

export function isLeapYear(year: number): boolean {
  return (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0
}

export interface YearProgress {
  year: number
  totalDays: number
  dayOfYear: number
  passed: number
  remaining: number
  percent: number
}

/** 当年进度：今天计入「已过」，已过 + 还剩 = 全年天数 */
export function yearProgress(today: string): YearProgress {
  const { year } = parseDayKey(today)
  const totalDays = isLeapYear(year) ? 366 : 365
  const dayOfYear = daysBetween(`${year}-01-01`, today) + 1
  return {
    year,
    totalDays,
    dayOfYear,
    passed: dayOfYear,
    remaining: totalDays - dayOfYear,
    percent: Math.round((dayOfYear / totalDays) * 100),
  }
}

function clampMonthDay(year: number, month: number, day: number): string {
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  return toDayKey(year, month, Math.min(day, lastDay))
}

/** 纪念日的下一次发生日期；一次性日期已过则返回 null */
export function nextAnniversaryDate(item: Anniversary, today: string): string | null {
  const { month, day } = parseDayKey(item.date)
  if (!item.repeatYearly) return item.date >= today ? item.date : null
  const currentYear = parseDayKey(today).year
  const thisYear = clampMonthDay(currentYear, month, day)
  if (thisYear >= today) return thisYear
  return clampMonthDay(currentYear + 1, month, day)
}

export interface AnniversaryCountdown {
  item: Anniversary
  nextDate: string
  daysLeft: number
}

/** 按「下一次发生」升序取最近 N 个纪念日 */
export function upcomingAnniversaries(
  items: Anniversary[],
  today: string,
  limit = 3,
): AnniversaryCountdown[] {
  return items
    .map((item) => {
      const nextDate = nextAnniversaryDate(item, today)
      return nextDate ? { item, nextDate, daysLeft: daysBetween(today, nextDate) } : null
    })
    .filter((entry): entry is AnniversaryCountdown => entry !== null)
    .sort((a, b) => a.daysLeft - b.daysLeft || a.item.title.localeCompare(b.item.title, 'zh-CN'))
    .slice(0, limit)
}

export interface HolidayCountdown {
  period: HolidayPeriod
  daysLeft: number
  ongoing: boolean
}

export function upcomingHoliday(
  periods: HolidayPeriod[],
  today: string,
): HolidayCountdown | null {
  const candidates = periods
    .filter((period) => period.end >= today)
    .sort((a, b) => a.start.localeCompare(b.start))
  const period = candidates[0]
  if (!period) return null
  return {
    period,
    daysLeft: Math.max(0, daysBetween(today, period.start)),
    ongoing: today >= period.start,
  }
}

export function holidayOnDate(
  periods: HolidayPeriod[],
  date: string,
): HolidayPeriod | undefined {
  return periods.find((period) => period.start <= date && date <= period.end)
}

export function anniversariesOnDate(items: Anniversary[], date: string): Anniversary[] {
  return items.filter((item) => nextAnniversaryDate(item, date) === date)
}

/** 指定年份中纪念日的落点日期（每年重复的落到该年对应日） */
export function anniversaryDatesInYear(items: Anniversary[], year: number): string[] {
  return items.map((item) => {
    const { month, day } = parseDayKey(item.date)
    return item.repeatYearly ? clampMonthDay(year, month, day) : item.date
  })
}

/** 保存年度清单前规范化：丢掉空白行、补齐勾选状态 */
export function sanitizeGoalBlocks(blocks: AnnualGoalBlock[]): AnnualGoalBlock[] {
  return blocks
    .filter((block) => block.text.trim().length > 0)
    .map((block) => ({
      id: block.id,
      type: block.type === 'check' ? 'check' : 'text',
      text: block.text.trim(),
      checked: block.type === 'check' ? Boolean(block.checked) : undefined,
    }))
}

/**
 * 清单完成数：只统计「标签区」之前的项。
 * 标签行及其下方各项是对某个未按标签分类的项的补充，不纳入完成数（分子分母都不算）。
 */
export function countGoalChecks(blocks: AnnualGoalBlock[]): { done: number; total: number } {
  const checks: AnnualGoalBlock[] = []
  for (const block of blocks) {
    if (block.type === 'text') break
    if (block.type === 'check') checks.push(block)
  }
  return { done: checks.filter((block) => block.checked).length, total: checks.length }
}

export interface SleepPart {
  label: string
  /** 未打卡时为 undefined */
  time?: string
}

export interface SleepSummary {
  /** duration=正常计算时长，partial=只打了一项，none=两项都没打 */
  mode: 'duration' | 'partial' | 'none'
  hours?: number
  parts: SleepPart[]
}

/** 以中午 12:00 为日界，把打卡时刻归到所属「睡眠日」，与健康页早睡判定口径一致 */
function sleepDayKey(iso: string): string {
  const value = new Date(iso)
  if (Number.isNaN(value.getTime())) return ''
  const day = new Date(value.getFullYear(), value.getMonth(), value.getDate())
  if (value.getHours() >= 12) day.setDate(day.getDate() + 1)
  return toDayKey(day.getFullYear(), day.getMonth() + 1, day.getDate())
}

/**
 * 当日睡眠展示：不取默认时长。
 * 早睡/早起都打卡 → 计算时长；只打一项 → 已打卡项目+时间 与 未打卡项目+未打卡；都没打 → 未记录。
 */
export function summarizeSleep(checkIns: HabitCheckIn[], date?: string): SleepSummary {
  const latestAt = (habitId: string): string | undefined =>
    checkIns
      .filter(
        (item) =>
          item.habitId === habitId &&
          item.checkedInAt &&
          (!date || sleepDayKey(item.checkedInAt) === date),
      )
      .sort((a, b) => (b.checkedInAt ?? '').localeCompare(a.checkedInAt ?? ''))[0]
      ?.checkedInAt

  const sleepAt = latestAt(HEALTH_HABIT_ID.sleep)
  const wakeAt = latestAt(HEALTH_HABIT_ID.wake)
  const parts: SleepPart[] = [
    { label: '早睡', time: sleepAt ? formatTime(new Date(sleepAt)) : undefined },
    { label: '早起', time: wakeAt ? formatTime(new Date(wakeAt)) : undefined },
  ]
  if (!sleepAt && !wakeAt) return { mode: 'none', parts }
  if (sleepAt && wakeAt) {
    const diff = new Date(wakeAt).getTime() - new Date(sleepAt).getTime()
    if (Number.isFinite(diff) && diff > 0 && diff <= 24 * 3_600_000) {
      return { mode: 'duration', hours: Math.round((diff / 3_600_000) * 10) / 10, parts }
    }
  }
  return { mode: 'partial', parts }
}

/** 当日回顾「健康打卡」明细：早睡/早起取跨日配对时间，其余取当天实际打卡数据 */
export function healthDetail(
  habitId: string,
  item: HabitCheckIn | undefined,
  sleep: SleepSummary,
  goal: HealthGoal | null,
): string {
  if (habitId === HEALTH_HABIT_ID.sleep || habitId === HEALTH_HABIT_ID.wake) {
    const label = habitId === HEALTH_HABIT_ID.sleep ? '早睡' : '早起'
    return sleep.parts.find((part) => part.label === label)?.time ?? '未记录'
  }
  if (habitId === HEALTH_HABIT_ID.water) {
    const ml = item?.waterMl
    if (ml === undefined) return '未记录'
    return goal && ml < goal.waterTargetMl
      ? `${ml}ml / 目标 ${goal.waterTargetMl}ml`
      : `${ml}ml`
  }
  if (habitId === HEALTH_HABIT_ID.skincare || habitId === HEALTH_HABIT_ID.cooking) {
    return item?.selectedItems?.length ? item.selectedItems.join('、') : '未记录'
  }
  if (habitId === HEALTH_HABIT_ID.footbath) {
    return item?.done ? '已打卡' : '未记录'
  }
  if (habitId === HEALTH_HABIT_ID.weigh) {
    return item?.weightKg !== undefined ? `${item.weightKg}kg` : '未记录'
  }
  if (habitId === HEALTH_HABIT_ID.exercise) {
    const parts: string[] = []
    if (item?.exerciseTypes?.length) parts.push(item.exerciseTypes.join('、'))
    if (item?.exerciseMinutes !== undefined) parts.push(`${item.exerciseMinutes}分钟`)
    return parts.length > 0 ? parts.join(' · ') : '未记录'
  }
  if (item?.checkedInAt) {
    return `打卡于 ${formatTime(new Date(item.checkedInAt))}`
  }
  return '未记录'
}

export interface MonthCell {
  date: string | null
  day: number | null
  isToday: boolean
}

/** 周一为起点的月历网格 */
export function monthCells(year: number, month: number, today: string): MonthCell[] {
  const firstWeekday = (new Date(Date.UTC(year, month - 1, 1)).getUTCDay() + 6) % 7
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate()
  const cells: MonthCell[] = Array.from({ length: firstWeekday }, () => ({
    date: null,
    day: null,
    isToday: false,
  }))
  for (let day = 1; day <= lastDay; day += 1) {
    const date = toDayKey(year, month, day)
    cells.push({ date, day, isToday: date === today })
  }
  while (cells.length % 7 !== 0) {
    cells.push({ date: null, day: null, isToday: false })
  }
  return cells
}
