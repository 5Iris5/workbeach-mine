import type { MoodValue } from './mood-entry'
import type { TaskCategory, TaskCycle } from './task'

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

/** 统计复盘时间维度；custom 表示自定义 from/to */
export type ReviewPeriod = 'week' | 'month' | 'year' | 'custom'

/** 当前区间与等长的前一个区间（用于环比） */
export interface ReviewRange {
  period: ReviewPeriod
  from: string
  to: string
  previousFrom: string
  previousTo: string
  hasPrevious: boolean
}

/** 单项指标及较上周期环比；rate 类指标 diff 单位为百分点(pp) */
export interface ReviewMetric {
  key: 'focusMinutes' | 'taskRate' | 'healthRate' | 'moodDays' | 'noteCount' | 'activeDays'
  label: string
  value: number
  unit: string
  isRate: boolean
  previous: number | null
  diff: number | null
  percent: number | null
}

export interface ReviewOverview {
  range: ReviewRange
  cards: ReviewMetric[]
}

export interface ReviewFocusDatePoint {
  date: string
  minutes: number
  sessions: number
  abandoned: number
}
export interface ReviewFocusTopicPoint {
  topicName: string
  minutes: number
  count: number
}
export interface ReviewFocusSlotPoint {
  slot: 'morning' | 'afternoon' | 'evening'
  minutes: number
  count: number
}
export interface ReviewFocus {
  range: ReviewRange
  totalMinutes: number
  sessionCount: number
  abandonedCount: number
  streakDays: number
  byDate: ReviewFocusDatePoint[]
  byTopic: ReviewFocusTopicPoint[]
  bySlot: ReviewFocusSlotPoint[]
}

export interface ReviewTaskGroup {
  done: number
  total: number
  rate: number
}
export interface ReviewTasks {
  range: ReviewRange
  done: number
  total: number
  rate: number
  byCategory: (ReviewTaskGroup & { category: TaskCategory })[]
  byCycle: (ReviewTaskGroup & { cycle: TaskCycle })[]
  annualGoal: (ReviewTaskGroup & { year: number }) | null
}

export interface ReviewHealthHabitPoint {
  habitId: string
  name: string
  done: number
  days: number
  rate: number
}
export interface ReviewHealthDatePoint {
  date: string
  done: number
  total: number
  mood: MoodValue | null
  sleepHours: number | null
  weightKg: number | null
}
export interface ReviewHealth {
  range: ReviewRange
  totalDays: number
  daysCovered: number
  done: number
  totalPossible: number
  rate: number
  byHabit: ReviewHealthHabitPoint[]
  byDate: ReviewHealthDatePoint[]
  reasons: { reason: string; count: number }[]
  moodDistribution: { mood: MoodValue; count: number; percent: number }[]
  sleepSeries: {
    date: string
    hours: number | null
    sleepTime: string | null
    wakeTime: string | null
  }[]
  weightSeries: {
    date: string
    weightKg: number | null
    afterExerciseWeightKg: number | null
  }[]
}

export type ReviewHeatmapLevel = 0 | 1 | 2 | 3 | 4
export interface ReviewHeatmapDay {
  date: string
  score: number
  level: ReviewHeatmapLevel
  focusMinutes: number
  tasksDone: number
  healthDone: number
  hasMood: boolean
}
export interface ReviewHeatmap {
  year: number
  days: ReviewHeatmapDay[]
  activeDays: number
  totalFocusMinutes: number
  maxScore: number
}
