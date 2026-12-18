export type MoodValue = 'worried' | 'frown' | 'meh' | 'laugh'

/** 每个用户每天一条心情记录；date 为 YYYY-MM-DD */
export interface MoodEntry {
  id: string
  date: string
  mood: MoodValue
  createdAt: string
  updatedAt: string
  userId: string
}
