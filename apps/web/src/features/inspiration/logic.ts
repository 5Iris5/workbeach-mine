import type { Note } from '@workbeach/shared'
import { formatDate } from '../../lib/date'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

export interface NoteTimelineDay {
  date: string
  monthDay: string
  weekday: string
  isToday: boolean
  items: Note[]
}

function parseDayKey(date: string): Date {
  const [year, month, day] = date.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** ISO 时间串转本地 YYYY-MM-DD */
export function noteDayKey(iso: string): string {
  return formatDate(new Date(iso))
}

export function formatNoteDate(iso: string): string {
  const day = noteDayKey(iso)
  if (!day) return ''
  const parsed = parseDayKey(day)
  return `${parsed.getFullYear()}年${parsed.getMonth() + 1}月${parsed.getDate()}日`
}

export function formatNoteTime(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return ''
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function noteHeadline(note: Note): string {
  const title = note.title?.trim()
  if (title) return title
  const firstLine = note.content.trim().split('\n')[0] ?? ''
  return firstLine.length > 40 ? `${firstLine.slice(0, 40)}…` : firstLine
}

export function noteSummary(note: Note): string {
  if (note.title?.trim()) return note.content.trim()
  return note.content.trim().split('\n').slice(1).join(' ').trim() || note.content.trim()
}

export function parseTagsInput(value: string): string[] {
  return [...new Set(value.split(/[,，、\s]+/).map((tag) => tag.trim()).filter(Boolean))]
}

export function collectNoteTags(notes: Note[]): string[] {
  const counts = new Map<string, number>()
  for (const note of notes) {
    for (const tag of note.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([tag]) => tag)
}

/** 左侧卡片搜索与标签筛选；右侧时间轴始终展示全量记录 */
export function filterNotes(notes: Note[], query: string, tag: string | null): Note[] {
  const keyword = query.trim().toLowerCase()
  return notes.filter((note) => {
    if (tag && !(note.tags ?? []).includes(tag)) return false
    if (!keyword) return true
    return [note.title ?? '', note.content, ...(note.tags ?? [])]
      .join(' ')
      .toLowerCase()
      .includes(keyword)
  })
}

/** 按天由近到远分组；今天节点始终置顶，即使当天还没有便签 */
export function groupNotesByDay(notes: Note[], today: string): NoteTimelineDay[] {
  const byDate = new Map<string, Note[]>()
  for (const note of notes) {
    const day = noteDayKey(note.createdAt)
    if (!day) continue
    const list = byDate.get(day) ?? []
    list.push(note)
    byDate.set(day, list)
  }
  byDate.set(today, byDate.get(today) ?? [])

  return [...byDate.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const parsed = parseDayKey(date)
      const items = (byDate.get(date) ?? []).sort((a, b) =>
        b.createdAt.localeCompare(a.createdAt),
      )
      return {
        date,
        monthDay: `${parsed.getMonth() + 1}月${parsed.getDate()}日`,
        weekday: `星期${WEEKDAYS[parsed.getDay()]}`,
        isToday: date === today,
        items,
      }
    })
}
