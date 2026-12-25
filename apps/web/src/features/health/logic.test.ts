import { describe, expect, it } from 'vitest'
import {
  COOKING_OPTIONS,
  HEALTH_HABIT_ID,
  type HabitCheckIn,
  type HealthGoal,
} from '@workbeach/shared'
import { getWeekDays, weekStartKey } from '../../lib/date'
import {
  autoWeight,
  buildHabitRanking,
  buildWeeklyMissed,
  buildWeeklyRanking,
  composeExerciseTypes,
  computeSleepHours,
  daysInYear,
  evaluateTodayCards,
  exerciseWeightDelta,
  isCheckInBeforeTarget,
  monthDayKeys,
  splitExerciseTypes,
} from './logic'

const goal: HealthGoal = {
  id: 'goal-1',
  sleepTime: '23:30',
  wakeTime: '09:00',
  waterTargetMl: 1200,
  startWeightKg: null,
  targetWeightKg: null,
  exerciseWeightKg: null,
  createdAt: '2026-12-18T00:00:00.000Z',
  updatedAt: '2026-12-18T00:00:00.000Z',
  userId: 'local-user',
}

function record(
  habitId: string,
  date: string,
  patch: Partial<HabitCheckIn> = {},
): HabitCheckIn {
  return {
    id: `${habitId}-${date}`,
    habitId,
    date,
    done: false,
    createdAt: `${date}T00:00:00.000Z`,
    updatedAt: `${date}T00:00:00.000Z`,
    userId: 'local-user',
    ...patch,
  }
}

const localIso = (y: number, m: number, d: number, h: number, min: number) =>
  new Date(y, m - 1, d, h, min).toISOString()

describe('早睡/早起时间判定', () => {
  it('早于目标判成功，跨零点（00:30 相对 23:30）判失败', () => {
    expect(isCheckInBeforeTarget(localIso(2026, 12, 18, 23, 20), '23:30')).toBe(true)
    expect(isCheckInBeforeTarget(localIso(2026, 12, 18, 23, 30), '23:30')).toBe(false)
    expect(isCheckInBeforeTarget(localIso(2026, 12, 19, 0, 30), '23:30')).toBe(false)
    expect(isCheckInBeforeTarget(localIso(2026, 12, 18, 8, 30), '09:00')).toBe(true)
    expect(isCheckInBeforeTarget(localIso(2026, 12, 18, 9, 10), '09:00')).toBe(false)
    expect(isCheckInBeforeTarget(localIso(2026, 12, 18, 15, 50), '09:00')).toBe(false)
  })
})

describe('今日打卡卡片状态', () => {
  it('失败时仍展示时间但不计入完成；喝水/称重/多选按规则判定', () => {
    const today = '2026-12-18'
    const cards = evaluateTodayCards(
      [
        record(HEALTH_HABIT_ID.sleep, today, {
          checkedInAt: localIso(2026, 12, 19, 0, 30),
          done: false,
        }),
        record(HEALTH_HABIT_ID.wake, today, {
          checkedInAt: localIso(2026, 12, 18, 8, 45),
          done: true,
        }),
        record(HEALTH_HABIT_ID.water, today, { waterMl: 900, done: false }),
        record(HEALTH_HABIT_ID.skincare, today, { selectedItems: ['水乳'], done: true }),
        record(HEALTH_HABIT_ID.footbath, today, { done: true }),
        record(HEALTH_HABIT_ID.weigh, today, { weightKg: 62.4, done: true }),
        record(HEALTH_HABIT_ID.cooking, today, {
          selectedItems: [...COOKING_OPTIONS],
          done: true,
        }),
      ],
      today,
      goal,
    )
    const byKey = Object.fromEntries(cards.map((card) => [card.key, card]))
    expect(byKey.sleep).toMatchObject({ done: false, label: '00:30' })
    expect(byKey.wake).toMatchObject({ done: true, label: '08:45' })
    expect(byKey.water).toMatchObject({ done: false, label: '900ml' })
    expect(byKey.skincare.done).toBe(true)
    expect(byKey.footbath.label).toBe('已打卡')
    expect(byKey.weigh).toMatchObject({ done: true, label: '62.4kg' })
    expect(byKey.exercise).toMatchObject({ done: false, label: '点击记录' })
    expect(byKey.cooking.done).toBe(true)
    expect(cards.filter((card) => card.done)).toHaveLength(5)
    expect(cards).toHaveLength(8)
  })
})

describe('睡眠时长、周排行与未完成原因', () => {
  it('未打卡时睡觉时长默认 7.5h，有配对记录时按时间差计算', () => {
    expect(computeSleepHours([])).toBe(7.5)
    expect(
      computeSleepHours([
        record(HEALTH_HABIT_ID.sleep, '2026-12-18', {
          checkedInAt: localIso(2026, 12, 18, 23, 30),
        }),
        record(HEALTH_HABIT_ID.wake, '2026-12-19', {
          checkedInAt: localIso(2026, 12, 19, 8, 0),
        }),
      ]),
    ).toBe(8.5)
  })

  it('排行按本周完成天数降序且最多 7 天，未来日期不计入未完成', () => {
    const weekDays = getWeekDays(new Date(2026, 11, 18))
    const monday = weekDays[0].key
    const wednesday = weekDays[2].key
    const thursday = weekDays[3].key
    const friday = weekDays[4].key
    const checkIns = [
      record(HEALTH_HABIT_ID.sleep, monday, { done: true }),
      record(HEALTH_HABIT_ID.sleep, wednesday, { done: true }),
      record(HEALTH_HABIT_ID.wake, monday, { done: true, reason: '太累' }),
    ]
    const ranking = buildWeeklyRanking(checkIns, weekDays)
    expect(ranking[0].count).toBe(2)
    expect(ranking[0].percent).toBeCloseTo((2 / 7) * 100)

    const missed = buildWeeklyMissed(
      [
        ...checkIns,
        record(HEALTH_HABIT_ID.sleep, friday, { done: false, reason: '加班' }),
      ],
      weekDays,
      thursday,
    )
    const sleepRow = missed.find((row) => row.id === HEALTH_HABIT_ID.sleep)!
    expect(sleepRow.cells[0].missed).toBe(false)
    expect(sleepRow.cells[4].missed).toBe(false)
    expect(sleepRow.reasons).toEqual([])
    expect(sleepRow.cells[2].missed).toBe(false)
    expect(sleepRow.cells[3].missed).toBe(true)

    const wakeRow = missed.find((row) => row.id === HEALTH_HABIT_ID.wake)!
    expect(wakeRow.cells[0].missed).toBe(false)
    expect(wakeRow.cells[2].missed).toBe(true)
  })

  it('自然周键按周一重置，自然月天数正确', () => {
    expect(weekStartKey(new Date(2026, 11, 14))).toBe('2026-12-14') // 周一
    expect(weekStartKey(new Date(2026, 11, 18))).toBe('2026-12-14') // 周五
    expect(weekStartKey(new Date(2026, 11, 20))).toBe('2026-12-14') // 周日
    expect(weekStartKey(new Date(2026, 11, 21))).toBe('2026-12-21') // 下周一
    expect(monthDayKeys(2026, 10)).toHaveLength(31)
    expect(monthDayKeys(2026, 2)).toHaveLength(28)
    expect(monthDayKeys(2028, 2)).toHaveLength(29)
  })

  it('起始体重留空自动取最早称重', () => {
    const checkIns = [
      record(HEALTH_HABIT_ID.weigh, '2026-12-10', { weightKg: 64 }),
      record(HEALTH_HABIT_ID.weigh, '2026-12-18', { weightKg: 62 }),
    ]
    expect(autoWeight(checkIns, 'earliest')).toBe(64)
    expect(autoWeight(checkIns, 'latest')).toBe(62)
  })

  it('排行按月/按年区间累计，进度条按周期总天数计算', () => {
    const checkIns = [
      record(HEALTH_HABIT_ID.cooking, '2026-10-05', { done: true }),
      record(HEALTH_HABIT_ID.cooking, '2026-12-02', { done: true }),
      record(HEALTH_HABIT_ID.cooking, '2026-12-18', { done: true }),
      record(HEALTH_HABIT_ID.sleep, '2026-12-18', { done: false }),
    ]
    const monthRows = buildHabitRanking(
      checkIns,
      '2026-12-01',
      '2026-12-31',
      monthDayKeys(2026, 12).length,
    )
    expect(monthRows[0].id).toBe(HEALTH_HABIT_ID.cooking)
    expect(monthRows[0].count).toBe(2)
    expect(monthRows[0].totalDays).toBe(31)
    expect(monthRows[0].percent).toBeCloseTo((2 / 31) * 100)

    const yearRows = buildHabitRanking(
      checkIns,
      '2026-01-01',
      '2026-12-31',
      daysInYear(2026),
    )
    expect(yearRows[0].count).toBe(3)
    expect(yearRows[0].totalDays).toBe(365)
    expect(yearRows[0].percent).toBeCloseTo((3 / 365) * 100)
    expect(daysInYear(2028)).toBe(366)
  })
})

describe('运动计算体重（称重 − 运动后体重）', () => {
  const date = '2026-12-25'

  it('两者同时存在才做差，保留负值并消除浮点误差', () => {
    expect(
      exerciseWeightDelta(
        [
          record(HEALTH_HABIT_ID.weigh, date, { weightKg: 57.5 }),
          record(HEALTH_HABIT_ID.exercise, date, {
            afterExerciseWeightKg: 57.3,
          }),
        ],
        date,
      ),
    ).toBe(0.2)
    expect(
      exerciseWeightDelta(
        [
          record(HEALTH_HABIT_ID.weigh, date, { weightKg: 57.3 }),
          record(HEALTH_HABIT_ID.exercise, date, {
            afterExerciseWeightKg: 57.5,
          }),
        ],
        date,
      ),
    ).toBe(-0.2)
  })

  it('缺任一项、不是同一天或值为 null 时默认为 0', () => {
    expect(
      exerciseWeightDelta(
        [record(HEALTH_HABIT_ID.weigh, date, { weightKg: 57.5 })],
        date,
      ),
    ).toBe(0)
    expect(
      exerciseWeightDelta(
        [record(HEALTH_HABIT_ID.exercise, date, { afterExerciseWeightKg: 57.3 })],
        date,
      ),
    ).toBe(0)
    expect(
      exerciseWeightDelta(
        [
          record(HEALTH_HABIT_ID.weigh, '2026-12-24', { weightKg: 57.5 }),
          record(HEALTH_HABIT_ID.exercise, date, {
            afterExerciseWeightKg: 57.3,
          }),
        ],
        date,
      ),
    ).toBe(0)
    expect(
      exerciseWeightDelta(
        [
          record(HEALTH_HABIT_ID.weigh, date, { weightKg: 57.5 }),
          record(HEALTH_HABIT_ID.exercise, date, {
            afterExerciseWeightKg: undefined,
          }),
        ],
        date,
      ),
    ).toBe(0)
  })
})

describe('运动打卡卡片', () => {
  it('记录运动类型与时长后展示文案并标记完成', () => {
    const empty = evaluateTodayCards([], '2026-12-24', goal)
    const emptyExercise = empty.find((card) => card.key === 'exercise')
    expect(emptyExercise?.done).toBe(false)
    expect(emptyExercise?.label).toBe('点击记录')

    const cards = evaluateTodayCards(
      [record(HEALTH_HABIT_ID.exercise, '2026-12-24', {
        done: true,
        exerciseTypes: ['跑步', '游泳'],
        exerciseMinutes: 35,
        afterExerciseWeightKg: 57.9,
      })],
      '2026-12-24',
      goal,
    )
    const exercise = cards.find((card) => card.key === 'exercise')
    expect(exercise?.done).toBe(true)
    expect(exercise?.label).toBe('跑步、游泳 · 35分钟')
  })
})

describe('运动类型多选与「其他」补充', () => {
  it('已存类型还原为选中项，未知类型归入「其他」补充文本', () => {
    expect(splitExerciseTypes()).toEqual({ selected: [], customText: '' })
    expect(splitExerciseTypes(['散步', '羽毛球', '其他'])).toEqual({
      selected: ['散步', '羽毛球', '其他'],
      customText: '',
    })
    expect(splitExerciseTypes(['跑步', '攀岩'])).toEqual({
      selected: ['跑步', '其他'],
      customText: '攀岩',
    })
  })

  it('「其他」补充文本替换占位项，空白时保留「其他」', () => {
    expect(composeExerciseTypes(['跳操', '其他'], '  攀岩  ')).toEqual(['跳操', '攀岩'])
    expect(composeExerciseTypes(['跳操', '其他'], '  ')).toEqual(['跳操', '其他'])
    expect(composeExerciseTypes([], '攀岩')).toEqual([])
  })
})
