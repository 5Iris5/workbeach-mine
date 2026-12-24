import type {
  ReviewFocusDatePoint,
  ReviewHealth,
  ReviewMetric,
  ReviewPeriod,
  ReviewRange,
} from '@workbeach/shared'
import { formatDate, periodRange, shiftDate } from '../../lib/date'

function parseDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function daysBetween(from: string, to: string): number {
  const ms = parseDayKey(to).getTime() - parseDayKey(from).getTime()
  return Math.round(ms / 86400000)
}

const WEEKDAY_LABELS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

/** 本地日界下的中文星期标签，用于热力图 hover 标题 */
export function weekdayLabel(dateKey: string): string {
  return WEEKDAY_LABELS[parseDayKey(dateKey).getDay()]
}

/** 热力图月份轴：每个自然月 1 号所在周列 → 「N月」，与 heatmapSpec 的 week 口径一致 */
export function heatmapMonthLabels(days: { date: string }[]): Record<number, string> {
  const first = days[0]
  if (!first) return {}
  const firstWeekday = parseDayKey(first.date).getDay()
  const labels: Record<number, string> = {}
  days.forEach((day, index) => {
    if (day.date.slice(8, 10) === '01') {
      labels[Math.floor((index + firstWeekday) / 7)] = `${Number(day.date.slice(5, 7))}月`
    }
  })
  return labels
}

/** 与后端 resolve_range 口径一致：当前区间 + 等长的前一个区间 */
export function resolveReviewRange(
  period: ReviewPeriod,
  anchor: string,
  customFrom?: string,
  customTo?: string,
): ReviewRange {
  if (period === 'custom' && customFrom && customTo) {
    const length = daysBetween(customFrom, customTo) + 1
    const previousTo = shiftDate(customFrom, -1)
    const previousFrom = shiftDate(previousTo, -(length - 1))
    return {
      period,
      from: customFrom,
      to: customTo,
      previousFrom,
      previousTo,
      hasPrevious: previousFrom >= '1900-01-01',
    }
  }
  const base = parseDayKey(anchor)
  let f = ''
  let t = ''
  let pf = ''
  let pt = ''
  if (period === 'week') {
    const range = periodRange(anchor, 'week')
    f = range.from
    t = range.to
    pf = shiftDate(f, -7)
    pt = shiftDate(f, -1)
  } else if (period === 'month') {
    const range = periodRange(anchor, 'month')
    f = range.from
    t = range.to
    const prevLast = new Date(base.getFullYear(), base.getMonth(), 0)
    const prevRange = periodRange(formatDate(prevLast), 'month')
    pf = prevRange.from
    pt = prevRange.to
  } else {
    f = `${base.getFullYear()}-01-01`
    t = `${base.getFullYear()}-12-31`
    pf = `${base.getFullYear() - 1}-01-01`
    pt = `${base.getFullYear() - 1}-12-31`
  }
  return { period, from: f, to: t, previousFrom: pf, previousTo: pt, hasPrevious: pf >= '1900-01-01' }
}

/** 按所选维度前/后翻一个周期，返回新的锚点日 */
export function shiftReviewAnchor(period: ReviewPeriod, anchor: string, direction: -1 | 1): string {
  if (period === 'week') return shiftDate(anchor, direction * 7)
  const base = parseDayKey(anchor)
  if (period === 'month') {
    const next = new Date(base.getFullYear(), base.getMonth() + direction, 1)
    return formatDate(next)
  }
  if (period === 'year') {
    return `${base.getFullYear() + direction}-01-01`
  }
  return shiftDate(anchor, direction)
}

/** 环比展示文案；比率类用百分点(pp)，其余用百分比；无上周期数据显「—」 */
export function formatDelta(metric: ReviewMetric): string {
  if (metric.diff === null) return '—'
  if (metric.isRate) {
    const sign = metric.diff > 0 ? '+' : ''
    return `${sign}${metric.diff} pp`
  }
  if (metric.percent === null) return '—'
  const sign = metric.percent > 0 ? '+' : ''
  return `${sign}${metric.percent}%`
}

export function formatMinutes(minutes: number): string {
  if (!minutes) return '0m'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? (rest ? `${hours}h ${rest}m` : `${hours}h`) : `${rest}m`
}

export function formatRangeLabel(range: ReviewRange): string {
  return `${range.from} ~ ${range.to}`
}

export interface ReviewPeriodOption {
  /** 写入 URL date 参数的锚点日 */
  key: string
  label: string
  hint?: string
}

/** 区间紧凑文案：同年省略第二个年份 */
export function compactRangeLabel(from: string, to: string): string {
  const left = from.replace(/-/g, '/')
  const right =
    from.slice(0, 4) === to.slice(0, 4) ? to.slice(5).replace('-', '/') : to.replace(/-/g, '/')
  return `${left} – ${right}`
}

/** 工具栏区间标签：当前周期带「本周/本月/今年」，历史周期只显示绝对区间 */
export function formatPeriodLabel(
  period: ReviewPeriod,
  range: ReviewRange,
  today: string,
): string {
  const current = today >= range.from && today <= range.to
  if (period === 'week') {
    return `${compactRangeLabel(range.from, range.to)}${current ? ' · 本周' : ''}`
  }
  if (period === 'month') {
    return `${range.from.slice(0, 4)} 年 ${Number(range.from.slice(5, 7))} 月${current ? ' · 本月' : ''}`
  }
  if (period === 'year') {
    return `${range.from.slice(0, 4)} 年${current ? ' · 今年' : ''}`
  }
  return compactRangeLabel(range.from, range.to)
}

/** 周下拉：最近 6 周（含本周），锚点取该周首日 */
export function buildWeekOptions(today: string, count = 6): ReviewPeriodOption[] {
  const current = periodRange(today, 'week')
  return Array.from({ length: count }, (_, index) => {
    const from = shiftDate(current.from, -7 * index)
    return {
      key: from,
      label: compactRangeLabel(from, shiftDate(from, 6)),
      hint: index === 0 ? '本周' : index === 1 ? '上周' : undefined,
    }
  })
}

/** 月面板：固定 12 个月格，锚点取该月 1 日 */
export function buildMonthOptions(year: number): ReviewPeriodOption[] {
  return Array.from({ length: 12 }, (_, index) => {
    const month = String(index + 1).padStart(2, '0')
    return { key: `${year}-${month}-01`, label: `${index + 1}月` }
  })
}

/** 年下拉：近 10 年 */
export function buildYearOptions(today: string, count = 10): ReviewPeriodOption[] {
  const current = Number(today.slice(0, 4))
  return Array.from({ length: count }, (_, index) => {
    const year = current - index
    return { key: `${year}-01-01`, label: `${year} 年`, hint: index === 0 ? '今年' : undefined }
  })
}

export const MIN_CUSTOM_DAYS = 2

/** 自定义区间自愈：至少 2 天且起不晚于止；changed 表示用户刚改的是哪一端 */
export function normalizeCustomRange(
  from: string,
  to: string,
  changed: 'from' | 'to' = 'from',
): { from: string; to: string } {
  if (from <= to && daysBetween(from, to) + 1 >= MIN_CUSTOM_DAYS) return { from, to }
  return changed === 'from'
    ? { from, to: shiftDate(from, MIN_CUSTOM_DAYS - 1) }
    : { from: shiftDate(to, -(MIN_CUSTOM_DAYS - 1)), to }
}

export function customDayCount(from: string, to: string): number {
  return daysBetween(from, to) + 1
}

/** 自定义以默认「最近 7 天」为当前周期，其余维度按今天是否落在区间内判断 */
export function isCurrentPeriod(period: ReviewPeriod, range: ReviewRange, today: string): boolean {
  if (period === 'custom') {
    return range.from === shiftDate(today, -6) && range.to === today
  }
  return today >= range.from && today <= range.to
}

export function resetCurrentLabel(period: ReviewPeriod): string {
  if (period === 'week') return '回到本周'
  if (period === 'month') return '回到本月'
  if (period === 'year') return '回到今年'
  return '最近 7 天'
}

export function stepPeriodLabel(period: ReviewPeriod, direction: -1 | 1): string {
  const unit = period === 'week' ? '周' : period === 'month' ? '月' : period === 'year' ? '年' : '区间'
  return `${direction === -1 ? '上一' : '下一'}${unit}`
}

/** 年维度下把按天专注点汇总成按月点，避免 365 根柱子 */
export function aggregateFocusByMonth(points: ReviewFocusDatePoint[]): ReviewFocusDatePoint[] {
  const map = new Map<string, ReviewFocusDatePoint>()
  for (const point of points) {
    const month = `${point.date.slice(0, 7)}-01`
    const entry = map.get(month) ?? { date: month, minutes: 0, sessions: 0, abandoned: 0 }
    entry.minutes += point.minutes
    entry.sessions += point.sessions
    entry.abandoned += point.abandoned
    map.set(month, entry)
  }
  return [...map.values()].sort((a, b) => a.date.localeCompare(b.date))
}

export interface SleepChartDatum {
  label: string
  date: string
  hours: number | null
  sleepTime: string | null
  wakeTime: string | null
  sleepOffset: number | null
  wakeOffset: number | null
}

/** HH:mm → 以中午 12:00 为 0 点的连续小时偏移，避免跨午夜折线从 23:30 骤降到 07:00 */
export function clockToNoonOffset(clock: string | null): number | null {
  if (!clock) return null
  const [hours, minutes] = clock.split(':').map(Number)
  if (!Number.isFinite(hours) || !Number.isFinite(minutes)) return null
  return ((hours * 60 + minutes + 720) % 1440) / 60
}

export function noonOffsetToClock(offset: number): string {
  const totalMinutes = Math.round(offset * 60)
  const minutes = (((totalMinutes + 720) % 1440) + 1440) % 1440
  return `${String(Math.floor(minutes / 60)).padStart(2, '0')}:${String(minutes % 60).padStart(2, '0')}`
}

/** 周/月/自定义按日；年按月平均（只对非空记录求均值） */
export function buildSleepChartData(
  series: ReviewHealth['sleepSeries'],
  period: ReviewPeriod,
): SleepChartDatum[] {
  if (period !== 'year') {
    return series.map((item) => ({
      ...item,
      label: item.date.slice(5),
      sleepOffset: clockToNoonOffset(item.sleepTime),
      wakeOffset: clockToNoonOffset(item.wakeTime),
    }))
  }
  const buckets = new Map<string, { hours: number[]; sleep: number[]; wake: number[] }>()
  for (const item of series) {
    const month = item.date.slice(0, 7)
    const entry = buckets.get(month) ?? { hours: [], sleep: [], wake: [] }
    if (item.hours !== null) entry.hours.push(item.hours)
    const sleep = clockToNoonOffset(item.sleepTime)
    if (sleep !== null) entry.sleep.push(sleep)
    const wake = clockToNoonOffset(item.wakeTime)
    if (wake !== null) entry.wake.push(wake)
    buckets.set(month, entry)
  }
  const avg = (values: number[]) =>
    values.length ? Math.round((values.reduce((sum, value) => sum + value, 0) / values.length) * 10) / 10 : null
  return [...buckets.entries()]
    .sort(([a], [b]) => a.localeCompare(b))
    .map(([month, entry]) => {
      const sleep = avg(entry.sleep)
      const wake = avg(entry.wake)
      return {
        label: month,
        date: `${month}-01`,
        hours: avg(entry.hours),
        sleepTime: sleep === null ? null : noonOffsetToClock(sleep),
        wakeTime: wake === null ? null : noonOffsetToClock(wake),
        sleepOffset: sleep,
        wakeOffset: wake,
      }
    })
}
