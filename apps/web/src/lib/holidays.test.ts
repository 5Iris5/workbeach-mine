import { describe, expect, it } from 'vitest'
import { isWorkday } from './holidays'

describe('isWorkday', () => {
  it('treats normal weekdays as workdays', () => {
    expect(isWorkday(new Date(2026, 11, 16))).toBe(true)
  })

  it('treats normal weekends as non-workdays', () => {
    expect(isWorkday(new Date(2026, 11, 19))).toBe(false)
  })

  it('treats official holidays as non-workdays', () => {
    expect(isWorkday(new Date(2026, 0, 1))).toBe(false)
    expect(isWorkday(new Date(2026, 9, 1))).toBe(false)
  })

  it('treats make-up workdays as workdays', () => {
    expect(isWorkday(new Date(2026, 0, 4))).toBe(true)
    expect(isWorkday(new Date(2026, 9, 10))).toBe(true)
  })

  it('falls back to weekday rule for years without a calendar', () => {
    expect(isWorkday(new Date(2030, 0, 1))).toBe(true)
  })
})
