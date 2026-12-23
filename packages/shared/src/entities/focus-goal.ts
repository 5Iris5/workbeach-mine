/** 按天存储的学习目标：某天未设置时 GET 返回 null，前端按 FOCUS_GOAL_DEFAULT_MINUTES 展示 */
export interface FocusGoal {
  id: string
  date: string
  targetMinutes: number
  createdAt: string
  updatedAt: string
  userId: string
}
