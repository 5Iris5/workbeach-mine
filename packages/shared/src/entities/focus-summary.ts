export type FocusPeriod = 'day' | 'week' | 'month'

export interface FocusTopicStat {
  topicId: string
  topicName: string
  minutes: number
  count: number
}

export interface FocusCheckInSlots {
  morning: boolean
  afternoon: boolean
  evening: boolean
}

/** 由已完成番茄派生的汇总视图，不落库 */
export interface FocusSummary {
  date: string
  period: FocusPeriod
  from: string
  to: string
  /** 有效分钟合计，放弃不计 */
  totalMinutes: number
  /** 完成番茄数 */
  sessionCount: number
  abandonedCount: number
  byTopic: FocusTopicStat[]
  streakDays: number
  checkInSlots: FocusCheckInSlots
}
