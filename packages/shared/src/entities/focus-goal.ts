/** 按天存储的学习目标，无默认值：某天未设置时 GET 返回 null */
export interface FocusGoal {
  id: string
  date: string
  targetMinutes: number
  createdAt: string
  updatedAt: string
  userId: string
}
