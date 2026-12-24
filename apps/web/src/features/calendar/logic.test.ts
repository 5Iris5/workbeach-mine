import { describe, expect, it } from 'vitest'
import type { AnnualGoalBlock, Anniversary, HabitCheckIn } from '@workbeach/shared'
import {
  countGoalChecks,
  daysBetween,
  healthDetail,
  holidayOnDate,
  monthCells,
  nextAnniversaryDate,
  sanitizeGoalBlocks,
  summarizeSleep,
  upcomingAnniversaries,
  upcomingHoliday,
  yearProgress,
} from './logic'
import { listHolidayPeriods } from '../../lib/holidays'

function checkIn(habitId: string, checkedInAt?: string): HabitCheckIn {
  return {
    id: `${habitId}-1`,
    habitId,
    date: '2026-12-19',
    done: true,
    checkedInAt,
    createdAt: '2026-12-19T00:00:00.000Z',
    updatedAt: '2026-12-19T00:00:00.000Z',
    userId: 'local-user',
  }
}

const SLEEP = 'health-sleep'
const WAKE = 'health-wake'

function anniversary(
  id: string,
  title: string,
  date: string,
  repeatYearly: boolean,
): Anniversary {
  return {
    id,
    title,
    date,
    repeatYearly,
    createdAt: '2026-01-01T00:00:00.000Z',
    updatedAt: '2026-01-01T00:00:00.000Z',
    userId: 'local-user',
  }
}

describe('yearProgress', () => {
  it('counts today as passed and adds up to the full year', () => {
    const result = yearProgress('2026-12-19')
    expect(result).toMatchObject({
      year: 2026,
      totalDays: 365,
      dayOfYear: 353,
      passed: 353,
      remaining: 12,
      percent: 97,
    })
    expect(result.passed + result.remaining).toBe(result.totalDays)
  })

  it('handles leap years', () => {
    expect(yearProgress('2024-12-31')).toMatchObject({ totalDays: 366, remaining: 0 })
  })
})

describe('anniversary countdown', () => {
  const today = '2026-12-19'

  it('rolls yearly anniversaries to next year once passed', () => {
    const item = anniversary('1', '妈妈生日', '2026-12-20', true)
    expect(nextAnniversaryDate(item, today)).toBe('2026-12-20')
    expect(nextAnniversaryDate({ ...item, date: '2026-12-18' }, today)).toBe('2027-12-18')
  })

  it('clamps Feb 29 on non-leap years', () => {
    const item = anniversary('2', '闰日', '2024-02-29', true)
    expect(nextAnniversaryDate(item, '2026-01-01')).toBe('2026-02-28')
  })

  it('drops passed one-time dates and keeps nearest three', () => {
    const items = [
      anniversary('1', '过去', '2026-01-01', false),
      anniversary('2', '近', '2026-12-25', false),
      anniversary('3', '中', '2027-01-10', true),
      anniversary('4', '远', '2027-03-01', true),
      anniversary('5', '最近', '2026-12-20', true),
    ]
    expect(upcomingAnniversaries(items, today, 3).map((entry) => entry.item.title)).toEqual([
      '最近',
      '近',
      '中',
    ])
  })
})

describe('holiday countdown', () => {
  const periods = listHolidayPeriods(2026)

  it('finds named holiday period on a date', () => {
    expect(holidayOnDate(periods, '2026-10-02')?.name).toBe('国庆节')
    expect(holidayOnDate(periods, '2026-12-19')).toBeUndefined()
  })

  it('reports no upcoming holiday once the calendar year is over', () => {
    expect(upcomingHoliday(periods, '2026-10-20')).toBeNull()
    expect(upcomingHoliday(periods, '2026-10-01')).toMatchObject({
      daysLeft: 0,
      ongoing: true,
    })
    expect(upcomingHoliday(periods, '2026-09-30')?.period.name).toBe('国庆节')
  })
})

describe('annual goal document blocks', () => {
  const block = (id: string, type: 'text' | 'check', text: string, checked?: boolean) =>
    ({ id, type, text, checked }) as AnnualGoalBlock

  it('drops blank lines and normalizes check state', () => {
    const result = sanitizeGoalBlocks([
      block('1', 'check', '  读完 12 本书  ', true),
      block('2', 'text', '    '),
      block('3', 'text', '健康相关'),
    ])
    expect(result).toEqual([
      { id: '1', type: 'check', text: '读完 12 本书', checked: true },
      { id: '3', type: 'text', text: '健康相关', checked: undefined },
    ])
  })

  it('counts only check rows', () => {
    expect(
      countGoalChecks([
        block('1', 'check', 'A', true),
        block('2', 'check', 'B'),
        block('3', 'text', '分组标题'),
      ]),
    ).toEqual({ done: 1, total: 2 })
  })

  it('ignores everything from the first label onwards (supplement rows)', () => {
    expect(
      countGoalChecks([
        block('1', 'check', 'A', true),
        block('2', 'check', 'B'),
        block('3', 'text', '户外徒步'),
        block('4', 'check', '浏阳大围山', true),
        block('5', 'check', '郴州狮子口'),
        block('6', 'text', '生活方面'),
        block('7', 'check', '每个月至少一次大清', true),
      ]),
    ).toEqual({ done: 1, total: 2 })
  })

  it('returns zero when the list starts with a label', () => {
    expect(
      countGoalChecks([
        block('1', 'text', '户外徒步'),
        block('2', 'check', '浏阳大围山', true),
      ]),
    ).toEqual({ done: 0, total: 0 })
  })
})

describe('sleep summary', () => {
  it('shows 未记录 when neither sleep nor wake is checked in', () => {
    expect(summarizeSleep([checkIn(SLEEP), checkIn(WAKE)]).mode).toBe('none')
  })

  it('shows checked item with time and unchecked item with 未打卡', () => {
    const result = summarizeSleep([checkIn(SLEEP, '2026-12-18T23:20:00'), checkIn(WAKE)])
    expect(result.mode).toBe('partial')
    expect(result.parts).toEqual([
      { label: '早睡', time: '23:20' },
      { label: '早起', time: undefined },
    ])
  })

  it('computes duration when both are checked in', () => {
    const result = summarizeSleep([
      checkIn(SLEEP, '2026-12-18T23:20:00'),
      checkIn(WAKE, '2026-12-19T07:50:00'),
    ])
    expect(result.mode).toBe('duration')
    expect(result.hours).toBe(8.5)
  })

  it('falls back to check-in times for an invalid interval', () => {
    const result = summarizeSleep([
      checkIn(SLEEP, '2026-12-19T09:00:00'),
      checkIn(WAKE, '2026-12-19T07:50:00'),
    ])
    expect(result.mode).toBe('partial')
    expect(result.parts[0].time).toBe('09:00')
  })

  it('pairs a late-night sleep check-in with next-morning wake check-in', () => {
    const result = summarizeSleep(
      [
        checkIn(SLEEP, '2026-12-18T23:20:00'),
        checkIn(WAKE, '2026-12-19T07:50:00'),
      ],
      '2026-12-19',
    )
    expect(result.mode).toBe('duration')
    expect(result.hours).toBe(8.5)
  })

  it('ignores check-ins belonging to another sleep day', () => {
    expect(
      summarizeSleep([checkIn(SLEEP, '2026-12-17T23:20:00')], '2026-12-19').mode,
    ).toBe('none')
  })
})

describe('monthCells and daysBetween', () => {
  it('builds Monday-first cells with today flagged', () => {
    const cells = monthCells(2026, 12, '2026-12-19')
    expect(cells.length % 7).toBe(0)
    expect(cells.filter((cell) => cell.isToday).map((cell) => cell.date)).toEqual([
      '2026-12-19',
    ])
    expect(daysBetween('2026-12-19', '2026-12-31')).toBe(12)
  })
})

describe('当日回顾健康打卡明细', () => {
  const sleep = summarizeSleep([])
  const goal = null

  it('运动行展示多选类型与运动时间', () => {
    const item = checkIn('health-exercise')
    item.exerciseTypes = ['游泳', '爬山', '攀岩']
    item.exerciseMinutes = 45
    expect(healthDetail('health-exercise', item, sleep, goal)).toBe('游泳、爬山、攀岩 · 45分钟')
  })

  it('运动行只有类型或只有时间时分别展示，都没有则未记录', () => {
    const onlyTypes = checkIn('health-exercise')
    onlyTypes.exerciseTypes = ['跑步']
    expect(healthDetail('health-exercise', onlyTypes, sleep, goal)).toBe('跑步')

    const onlyMinutes = checkIn('health-exercise')
    onlyMinutes.exerciseMinutes = 30
    expect(healthDetail('health-exercise', onlyMinutes, sleep, goal)).toBe('30分钟')

    expect(healthDetail('health-exercise', undefined, sleep, goal)).toBe('未记录')
  })

  it('其他习惯明细口径不变', () => {
    const weigh = checkIn('health-weigh')
    weigh.weightKg = 57.8
    expect(healthDetail('health-weigh', weigh, sleep, goal)).toBe('57.8kg')
    expect(healthDetail('health-footbath', checkIn('health-footbath'), sleep, goal)).toBe('已打卡')
  })
})
