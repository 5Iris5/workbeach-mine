import { describe, expect, it } from 'vitest'
import type { LifeCard, Schedule } from '@workbeach/shared'
import {
  collectTags,
  formatCardDate,
  groupSchedulesByDay,
  sanitizeHtml,
  stripHtml,
  weekdayLabel,
} from './logic'

function makeSchedule(id: string, date: string, startTime?: string): Schedule {
  return {
    id,
    title: id,
    date,
    startTime,
    done: false,
    createdAt: '2026-12-18T08:00:00.000Z',
    updatedAt: '2026-12-18T08:00:00.000Z',
    userId: 'local-user',
  }
}

function makeCard(id: string, tags: string[]): LifeCard {
  return {
    id,
    title: id,
    date: '2026-12-19',
    tags,
    content: '',
    createdAt: '2026-12-19T08:00:00.000Z',
    updatedAt: '2026-12-19T08:00:00.000Z',
    userId: 'local-user',
  }
}

describe('life logic', () => {
  it('formats YYYY-MM-DD as Chinese year/month/day', () => {
    expect(formatCardDate('2026-12-19')).toBe('2026年12月19日')
    expect(weekdayLabel('2026-12-19')).toBe('星期六')
  })

  it('groups schedules by day in descending order and keeps today on top', () => {
    const days = groupSchedulesByDay(
      [
        makeSchedule('a', '2026-12-18', '19:00'),
        makeSchedule('b', '2026-12-20', '10:00'),
        makeSchedule('c', '2026-12-18', '09:00'),
      ],
      '2026-12-19',
    )
    expect(days.map((day) => day.date)).toEqual([
      '2026-12-20',
      '2026-12-19',
      '2026-12-18',
    ])
    expect(days[1].items).toEqual([])
    expect(days[1].isToday).toBe(true)
    expect(days[2].items.map((item) => item.id)).toEqual(['c', 'a'])
    expect(days[2].weekday).toBe('星期五')
  })

  it('collects unique tags sorted by frequency', () => {
    expect(collectTags([makeCard('1', ['日常', '阅读']), makeCard('2', ['日常'])])).toEqual([
      '日常',
      '阅读',
    ])
  })

  it('strips html tags for plain text', () => {
    expect(stripHtml('<h2>标题</h2><p>正文&nbsp;&amp; 更多</p>')).toBe('标题 正文 & 更多')
  })

  it('sanitizes script tags and inline event handlers', () => {
    expect(sanitizeHtml('<p onclick="alert(1)">正文</p><script>bad()</script>')).toBe(
      '<p>正文</p>',
    )
  })
})
