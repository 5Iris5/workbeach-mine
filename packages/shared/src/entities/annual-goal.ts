/** 年度清单中的一行：普通文字行或带勾选框的行 */
export interface AnnualGoalBlock {
  id: string
  type: 'text' | 'check'
  text: string
  /** type='check' 时的勾选状态 */
  checked?: boolean
}

/** 年度清单：每年一份自由编辑的内容，展示效果即编辑时写入的效果 */
export interface AnnualGoal {
  id: string
  /** 归属年份，如 2026，每年一份文档 */
  year: number
  blocks: AnnualGoalBlock[]
  createdAt: string
  updatedAt: string
  userId: string
}
