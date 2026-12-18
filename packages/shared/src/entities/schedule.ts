export type ScheduleCategory = 'study' | 'work' | 'health' | 'life'

export interface Schedule {
  id: string
  title: string
  date: string
  startTime?: string
  endTime?: string
  allDay?: boolean
  category?: ScheduleCategory
  done: boolean
  createdAt: string
  updatedAt: string
  userId: string
}
