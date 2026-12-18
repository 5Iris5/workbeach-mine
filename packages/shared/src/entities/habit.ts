export type HabitDomain = 'daily' | 'health'

export interface Habit {
  id: string
  name: string
  icon?: string
  sortOrder?: number
  /** daily = 右栏每日习惯；health = 健康页固定 8 项打卡 */
  domain?: HabitDomain
  createdAt: string
  updatedAt: string
  userId: string
}
