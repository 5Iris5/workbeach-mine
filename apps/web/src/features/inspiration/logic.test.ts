import { describe, expect, it } from 'vitest'
import type { Note } from '@workbeach/shared'
import {
  collectNoteTags,
  filterNotes,
  formatNoteDate,
  formatNoteTime,
  groupNotesByDay,
  noteHeadline,
  parseTagsInput,
} from './logic'

function makeNote(id: string, year: number, month: number, day: number, hour: number, minute = 0): Note {
  const createdAt = new Date(year, month - 1, day, hour, minute).toISOString()
  return {
    id,
    content: `${id} 的内容`,
    pinned: false,
    tags: [],
    createdAt,
    updatedAt: createdAt,
    userId: 'local-user',
  }
}

describe('inspiration logic', () => {
  it('formats note date and time in local time', () => {
    const note = makeNote('a', 2026, 12, 19, 9, 5)
    expect(formatNoteDate(note.createdAt)).toBe('2026年12月19日')
    expect(formatNoteTime(note.createdAt)).toBe('09:05')
  })

  it('groups notes by day in descending order and keeps today on top', () => {
    const days = groupNotesByDay(
      [
        makeNote('a', 2026, 12, 18, 19),
        makeNote('b', 2026, 12, 19, 10),
        makeNote('c', 2026, 12, 18, 9),
      ],
      '2026-12-19',
    )
    expect(days.map((day) => day.date)).toEqual(['2026-12-19', '2026-12-18'])
    expect(days[0].items.map((item) => item.id)).toEqual(['b'])
    expect(days[0].isToday).toBe(true)
    expect(days[1].items.map((item) => item.id)).toEqual(['a', 'c'])
    expect(days[1].weekday).toBe('星期五')
  })

  it('keeps an empty today node when no notes exist today', () => {
    const days = groupNotesByDay([makeNote('a', 2026, 12, 18, 9)], '2026-12-19')
    expect(days[0].date).toBe('2026-12-19')
    expect(days[0].items).toEqual([])
    expect(days[0].isToday).toBe(true)
  })

  it('parses tags from comma or whitespace separated input', () => {
    expect(parseTagsInput('生活, 想法、灵感 生活')).toEqual(['生活', '想法', '灵感'])
  })

  it('collects unique tags sorted by frequency and uses headline fallback', () => {
    const a = { ...makeNote('a', 2026, 12, 19, 9), tags: ['生活', '想法'] }
    const b = { ...makeNote('b', 2026, 12, 19, 10), tags: ['生活'] }
    expect(collectNoteTags([a, b])).toEqual(['生活', '想法'])
    expect(noteHeadline(a)).toBe('a 的内容')
    expect(noteHeadline({ ...a, title: '书店' })).toBe('书店')
  })

  it('filters notes by keyword across title, content and tags, plus active tag', () => {
    const a = {
      ...makeNote('a', 2026, 12, 19, 9),
      title: '周末书店',
      content: '旧诗集',
      tags: ['生活', '想去'],
    }
    const b = {
      ...makeNote('b', 2026, 12, 19, 10),
      content: '慢下来才看得清',
      tags: ['摘录'],
    }
    expect(filterNotes([a, b], '诗集', null).map((note) => note.id)).toEqual(['a'])
    expect(filterNotes([a, b], '生活', null).map((note) => note.id)).toEqual(['a'])
    expect(filterNotes([a, b], '慢下来', '生活')).toEqual([])
    expect(filterNotes([a, b], '', '摘录').map((note) => note.id)).toEqual(['b'])
  })
})
