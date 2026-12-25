import {
  EXERCISE_OPTIONS,
  EXERCISE_OTHER,
  HEALTH_HABIT_ID,
  HEALTH_HABITS,
  HEALTH_SLEEP_HOURS_DEFAULT,
  type HabitCheckIn,
  type HealthGoal,
} from '@workbeach/shared'
import { formatTime, type WeekDay } from '../../lib/date'

export type HealthHabitKey = keyof typeof HEALTH_HABIT_ID

export interface HealthCardState {
  key: HealthHabitKey
  id: string
  name: string
  done: boolean
  label: string
  /** 打卡时间点（早睡/早起），用于失败时仍展示时间 */
  checkedInTime?: string
}

export interface RankingRow {
  rank: number
  id: string
  name: string
  count: number
  /** 当前统计周期的总天数（本周 7 / 本月当月天数 / 本年 365 或 366） */
  totalDays: number
  percent: number
}

export interface MissedCell {
  date: string
  done: boolean
  missed: boolean
  reason?: string
}

export interface MissedReason {
  date: string
  weekdayLabel: string
  reason: string
}

export interface MissedRow {
  id: string
  name: string
  cells: MissedCell[]
  reasons: MissedReason[]
}

export function findCheckIn(
  checkIns: HabitCheckIn[],
  habitId: string,
  date: string,
): HabitCheckIn | undefined {
  return checkIns.find((item) => item.habitId === habitId && item.date === date)
}

/** 已存的多选运动类型 → 弹窗选中项 + 「其他」补充文本 */
export function splitExerciseTypes(initial?: string[]): {
  selected: string[]
  customText: string
} {
  const known: readonly string[] = EXERCISE_OPTIONS.filter(
    (option) => option !== EXERCISE_OTHER,
  )
  const values = initial ?? []
  const selected = values.filter((value) => known.includes(value))
  const custom = values.filter((value) => !known.includes(value) && value !== EXERCISE_OTHER)
  if (custom.length > 0) {
    return { selected: [...selected, EXERCISE_OTHER], customText: custom.join('、') }
  }
  if (values.includes(EXERCISE_OTHER)) selected.push(EXERCISE_OTHER)
  return { selected, customText: '' }
}

/** 弹窗选中项 + 「其他」补充文本 → 落库的多选运动类型 */
export function composeExerciseTypes(selected: string[], customText: string): string[] {
  const custom = customText.trim()
  return selected.map((option) =>
    option === EXERCISE_OTHER && custom ? custom : option,
  )
}

/** 以中午 12:00 为日界：23:30 → 690，次日 00:30 → 750（晚于早睡目标） */
function minutesSinceNoon(hours: number, minutes: number): number {
  return (hours * 60 + minutes + 720) % 1440
}

/**
 * 早于目标值判成功：
 * - 晚间目标（早睡，如 23:30）：以中午为日界，跨零点 00:30 仍算「晚于 23:30」→ 失败；
 * - 早间目标（早起，如 09:00）：按当天时刻直接比较，08:30 成功、09:10 失败。
 */
export function isCheckInBeforeTarget(
  checkedInAt: string,
  targetTime: string,
): boolean {
  const date = new Date(checkedInAt)
  if (Number.isNaN(date.getTime())) return false
  const [targetHours, targetMinutes] = targetTime.split(':').map(Number)
  if (!Number.isFinite(targetHours) || !Number.isFinite(targetMinutes)) {
    return false
  }
  const targetTotal = targetHours * 60 + targetMinutes
  if (targetTotal >= 720) {
    return (
      minutesSinceNoon(date.getHours(), date.getMinutes()) <
      minutesSinceNoon(targetHours, targetMinutes)
    )
  }
  return date.getHours() * 60 + date.getMinutes() < targetTotal
}

/** 睡觉时长：取最近一次早睡与最近一次早起打卡的时间差，无法配对时显示默认 7.5h */
export function computeSleepHours(checkIns: HabitCheckIn[]): number {
  const latest = (habitId: string) =>
    checkIns
      .filter((item) => item.habitId === habitId && item.checkedInAt)
      .sort((a, b) => (b.checkedInAt ?? '').localeCompare(a.checkedInAt ?? ''))[0]

  const sleep = latest(HEALTH_HABIT_ID.sleep)
  const wake = latest(HEALTH_HABIT_ID.wake)
  if (!sleep?.checkedInAt || !wake?.checkedInAt) {
    return HEALTH_SLEEP_HOURS_DEFAULT
  }
  const diff =
    new Date(wake.checkedInAt).getTime() - new Date(sleep.checkedInAt).getTime()
  // 两次打卡需构成至少 1 小时且不超过 24 小时的睡眠区间，否则显示默认 7.5h
  if (!Number.isFinite(diff) || diff < 3_600_000 || diff > 24 * 3_600_000) {
    return HEALTH_SLEEP_HOURS_DEFAULT
  }
  return Math.round((diff / 3_600_000) * 10) / 10
}

export function formatSleepHours(hours: number): string {
  return `${Number.isInteger(hours) ? hours : hours.toFixed(1)}h`
}

/** 今日打卡 8 张卡的状态与展示文案（失败不标记，仅替换时间/数值） */
export function evaluateTodayCards(
  todayCheckIns: HabitCheckIn[],
  today: string,
  goal: HealthGoal,
): HealthCardState[] {
  return HEALTH_HABITS.map((habit) => {
    const key = habit.icon as HealthHabitKey
    const item = findCheckIn(todayCheckIns, HEALTH_HABIT_ID[key], today)
    return buildCardState(key, habit.name, item, goal)
  })
}

function buildCardState(
  key: HealthHabitKey,
  name: string,
  item: HabitCheckIn | undefined,
  goal: HealthGoal,
): HealthCardState {
  const base = { key, id: HEALTH_HABIT_ID[key], name }
  switch (key) {
    case 'sleep':
    case 'wake': {
      const time = item?.checkedInAt ? formatTime(new Date(item.checkedInAt)) : undefined
      const target = key === 'sleep' ? goal.sleepTime : goal.wakeTime
      return {
        ...base,
        done: Boolean(item?.checkedInAt && isCheckInBeforeTarget(item.checkedInAt, target)),
        label: time ?? '点击打卡',
        checkedInTime: time,
      }
    }
    case 'water': {
      const ml = item?.waterMl
      return {
        ...base,
        done: ml !== undefined && ml >= goal.waterTargetMl,
        label: ml !== undefined ? `${ml}ml` : '点击填写',
      }
    }
    case 'skincare':
    case 'cooking': {
      const selected = item?.selectedItems ?? []
      return {
        ...base,
        done: selected.length > 0,
        label: selected.length > 0 ? selected.join('、') : '点击选择',
      }
    }
    case 'footbath':
      return {
        ...base,
        done: Boolean(item?.done),
        label: item?.done ? '已打卡' : '点击打卡',
      }
    case 'weigh':
      return {
        ...base,
        done: item?.weightKg !== undefined,
        label: item?.weightKg !== undefined ? `${item.weightKg}kg` : '点击填写',
      }
    case 'exercise': {
      const types = item?.exerciseTypes ?? []
      const minutes = item?.exerciseMinutes
      const label = types.length > 0
        ? `${types.join('、')}${minutes !== undefined ? ` · ${minutes}分钟` : ''}`
        : minutes !== undefined
          ? `${minutes}分钟`
          : '点击记录'
      return { ...base, done: Boolean(item?.done), label }
    }
  }
}

/** 按指定日期区间累计完成天数降序排行，进度条 = 完成天数 / 周期总天数 */
export function buildHabitRanking(
  checkIns: HabitCheckIn[],
  from: string,
  to: string,
  totalDays: number,
): RankingRow[] {
  return HEALTH_HABITS.map((habit) => ({
    id: habit.id,
    name: habit.name,
    count: checkIns.filter(
      (item) =>
        item.habitId === habit.id &&
        item.done &&
        item.date >= from &&
        item.date <= to,
    ).length,
  }))
    .sort((a, b) => b.count - a.count)
    .map((row, index) => ({
      ...row,
      rank: index + 1,
      totalDays,
      percent: totalDays > 0 ? (row.count / totalDays) * 100 : 0,
    }))
}

/** 按本周 7 天累计完成天数降序排行（最多 7 天） */
export function buildWeeklyRanking(
  checkIns: HabitCheckIn[],
  weekDays: WeekDay[],
): RankingRow[] {
  return buildHabitRanking(
    checkIns,
    weekDays[0]?.key ?? '',
    weekDays[weekDays.length - 1]?.key ?? '',
    7,
  )
}

/** 本周未完成习惯矩阵；仅周一至今天计入未完成，未来日期留空 */
export function buildWeeklyMissed(
  checkIns: HabitCheckIn[],
  weekDays: WeekDay[],
  today: string,
): MissedRow[] {
  return HEALTH_HABITS.map((habit) => {
    const cells: MissedCell[] = weekDays.map((day) => {
      const item = findCheckIn(checkIns, habit.id, day.key)
      const done = Boolean(item?.done)
      const missed = day.key <= today && !done
      return {
        date: day.key,
        done,
        missed,
        reason: missed ? item?.reason?.trim() || undefined : undefined,
      }
    })
    const reasons: MissedReason[] = cells.flatMap((cell, index) =>
      cell.reason
        ? [
            {
              date: cell.date,
              weekdayLabel: `周${weekDays[index].weekdayLabel}`,
              reason: cell.reason,
            },
          ]
        : [],
    )
    return { id: habit.id, name: habit.name, cells, reasons }
  })
}

export function monthDayKeys(year: number, month: number): string[] {
  const count = new Date(year, month, 0).getDate()
  return Array.from({ length: count }, (_, index) => {
    const day = String(index + 1).padStart(2, '0')
    return `${year}-${String(month).padStart(2, '0')}-${day}`
  })
}

export function daysInYear(year: number): number {
  return new Date(year, 1, 29).getMonth() === 1 ? 366 : 365
}

/** 起始体重留空时取最早一次称重；latest 模式按日期倒序取最近称重 */
export function autoWeight(
  checkIns: HabitCheckIn[],
  mode: 'earliest' | 'latest',
): number | undefined {
  const weights = checkIns
    .filter(
      (item) =>
        item.habitId === HEALTH_HABIT_ID.weigh && item.weightKg !== undefined,
    )
    .sort((a, b) =>
      mode === 'earliest'
        ? a.date.localeCompare(b.date) || a.updatedAt.localeCompare(b.updatedAt)
        : b.date.localeCompare(a.date) || b.updatedAt.localeCompare(a.updatedAt),
    )
  return weights[0]?.weightKg
}

/** 当天「称重 − 运动后体重」；任一缺失则为 0，保留负值 */
export function exerciseWeightDelta(
  checkIns: HabitCheckIn[],
  date: string,
): number {
  const weigh = findCheckIn(checkIns, HEALTH_HABIT_ID.weigh, date)?.weightKg
  const afterExercise = findCheckIn(
    checkIns,
    HEALTH_HABIT_ID.exercise,
    date,
  )?.afterExerciseWeightKg
  if (weigh === undefined || afterExercise === undefined) return 0
  return Math.round((weigh - afterExercise) * 100) / 100
}
