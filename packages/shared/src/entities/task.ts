export type TaskStatus = 'todo' | 'done'
export type TaskCategory = 'study' | 'work'
/** 任务周期：日/周/月。默认 day；周/月任务用 focusDate 作锚点日，配合 from/to 取整周期 */
export type TaskCycle = 'day' | 'week' | 'month'

export interface Task {
  id: string
  title: string
  status: TaskStatus
  category: TaskCategory
  cycle: TaskCycle
  focusDate?: string
  createdAt: string
  updatedAt: string
  userId: string
}
