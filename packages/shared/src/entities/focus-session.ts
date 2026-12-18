export type FocusDurationMode = 'default' | 'custom'
export type FocusSessionStatus = 'completed' | 'abandoned'

export interface FocusSession {
  id: string
  /** 有效分钟：完成 = durationMinutes，放弃 = 0。统计与 Today 汇总都用此字段 */
  minutes: number
  /** 实际经过分钟（含放弃），仅用于列表灰显展示，不计入统计 */
  elapsedMinutes: number
  /** 归属日期 YYYY-MM-DD，按 startedAt 归属，跨天算开始那天 */
  date: string
  topicId: string
  /** 主题名快照，主题改名/停用不影响历史记录 */
  topicName: string
  durationMinutes: number
  durationMode: FocusDurationMode
  status: FocusSessionStatus
  startedAt: string
  endedAt: string
  taskId?: string
  createdAt: string
  updatedAt: string
  userId: string
}
