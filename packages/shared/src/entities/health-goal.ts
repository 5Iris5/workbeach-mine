export interface HealthGoal {
  id: string
  /** 早睡目标时间 HH:mm，一周只允许修改一次 */
  sleepTime: string
  /** 最近一次修改早睡目标所属自然周的周一日期 YYYY-MM-DD */
  sleepTimeUpdatedWeek?: string
  /** 早起起床时间 HH:mm */
  wakeTime: string
  /** 每日喝水目标 ml */
  waterTargetMl: number
  /** 体重起点 kg，留空自动取最早晨重 */
  startWeightKg?: number | null
  /** 目标体重 kg，以填入为准 */
  targetWeightKg?: number | null
  /** 运动计算体重 kg，留空自动跟随最近体重 */
  exerciseWeightKg?: number | null
  createdAt: string
  updatedAt: string
  userId: string
}
