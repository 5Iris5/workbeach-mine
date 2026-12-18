export interface FocusTopic {
  id: string
  name: string
  color?: string
  sortOrder: number
  /** 固定主题（如「其他」）不可删除；其余主题为真删除 */
  builtIn: boolean
  createdAt: string
  updatedAt: string
  userId: string
}
