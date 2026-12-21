import type { MoodValue } from './mood-entry'

export interface ReviewRecord {
  id: string
  scope: 'day' | 'task'
  targetId: string
  summary: string
  createdAt: string
  userId: string
}

/** 当日只读聚合：与日历页「当日回顾」同源，供 /api/review/daily 与 MCP get_daily_summary */
export interface DailySummary {
  date: string
  mood: MoodValue | null
  sleep: {
    mode: 'duration' | 'partial' | 'none'
    hours?: number
    text: string
  }
  tasksDone: number
  tasksTotal: number
  scheduleCount: number
  healthDone: number
  healthTotal: number
  focusMinutes: number
  noteCount: number
  holidayName?: string
  anniversaryTitles: string[]
}
