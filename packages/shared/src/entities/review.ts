export interface ReviewRecord {
  id: string
  scope: 'day' | 'task'
  targetId: string
  summary: string
  createdAt: string
  userId: string
}
