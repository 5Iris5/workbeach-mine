import { describe, expect, it } from 'vitest'
import {
  deriveCheckInSlots,
  formatDate,
  getWeekDays,
  periodRange,
  slotOf,
  streakDays,
} from './date'

describe('formatDate', () => {
  it('formats a date to YYYY-MM-DD', () => {
    expect(formatDate('2026-12-14T09:20:00.000Z')).toBe('2026-12-14')
  })

  it('returns empty string for invalid input', () => {
    expect(formatDate('not-a-date')).toBe('')
  })
})

describe('getWeekDays', () => {
  it('returns seven days starting from Monday', () => {
    const days = getWeekDays(new Date(2026, 11, 16))
    expect(days).toHaveLength(7)
    expect(days[0].weekdayLabel).toBe('一')
    expect(days[6].weekdayLabel).toBe('日')
  })

  it('anchors the week to the Monday of the given date', () => {
    const days = getWeekDays(new Date(2026, 11, 19))
    expect(days[0].key).toBe('2026-12-14')
    expect(days[6].key).toBe('2026-12-20')
  })
})

describe('periodRange', () => {
  it('returns the same day for day period', () => {
    expect(periodRange('2026-12-17', 'day')).toEqual({
      from: '2026-12-17',
      to: '2026-12-17',
    })
  })

  it('returns Monday to Sunday for week period, even for Sunday', () => {
    expect(periodRange('2026-12-20', 'week')).toEqual({
      from: '2026-12-14',
      to: '2026-12-20',
    })
  })

  it('returns first to last day for month period', () => {
    expect(periodRange('2026-02-17', 'month')).toEqual({
      from: '2026-02-01',
      to: '2026-02-28',
    })
  })

  it('handles leap year February', () => {
    expect(periodRange('2028-02-10', 'month').to).toBe('2028-02-29')
  })
})

describe('slotOf', () => {
  it('classifies morning / afternoon / evening by start hour', () => {
    expect(slotOf('2026-12-17T05:59:00')).toBe('evening')
    expect(slotOf('2026-12-17T06:00:00')).toBe('morning')
    expect(slotOf('2026-12-17T11:59:00')).toBe('morning')
    expect(slotOf('2026-12-17T12:00:00')).toBe('afternoon')
    expect(slotOf('2026-12-17T17:59:00')).toBe('afternoon')
    expect(slotOf('2026-12-17T18:00:00')).toBe('evening')
  })

  it('returns null for invalid input', () => {
    expect(slotOf('not-a-date')).toBeNull()
  })

  it('derives lit slots from completed session start times', () => {
    const slots = deriveCheckInSlots([
      '2026-12-17T09:00:00',
      '2026-12-17T20:00:00',
    ])
    expect(slots).toEqual({ morning: true, afternoon: false, evening: true })
  })
})

describe('streakDays', () => {
  it('counts consecutive days backwards from the anchor', () => {
    expect(streakDays(['2026-12-15', '2026-12-16', '2026-12-17'], '2026-12-17')).toBe(3)
  })

  it('crosses month boundary', () => {
    expect(streakDays(['2026-11-30', '2026-12-01'], '2026-12-01')).toBe(2)
  })

  it('returns 0 when the anchor has no completed record', () => {
    expect(streakDays(['2026-12-15', '2026-12-16'], '2026-12-17')).toBe(0)
  })

  it('stops at the first gap', () => {
    expect(streakDays(['2026-12-14', '2026-12-16', '2026-12-17'], '2026-12-17')).toBe(2)
  })
})
