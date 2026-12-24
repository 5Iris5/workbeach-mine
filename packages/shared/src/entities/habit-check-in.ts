export interface HabitCheckIn {
  id: string
  habitId: string
  date: string
  done: boolean
  /** 早睡/早起点击打卡时自动记录的当前时间（ISO 字符串） */
  checkedInAt?: string
  /** 喝水毫升数 */
  waterMl?: number
  /** 护肤 / 做饭等多选项目的选中项 */
  selectedItems?: string[]
  /** 起始体重（称重打卡），单位 kg */
  weightKg?: number
  /** 运动类型（多选；「其他」可补充为具体类型文本） */
  exerciseTypes?: string[]
  /** 运动时长（分钟） */
  exerciseMinutes?: number
  /** 运动后体重数值，单位 kg */
  afterExerciseWeightKg?: number
  /** 未完成原因（按习惯 × 日期填写） */
  reason?: string
  createdAt: string
  updatedAt: string
  userId: string
}
