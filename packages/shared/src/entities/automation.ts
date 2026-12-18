export type AutomationStatus = 'active' | 'paused'

export interface AutomationTask {
  id: string
  name: string
  schedule: string
  status: AutomationStatus
  createdAt: string
  updatedAt: string
  userId: string
}
