export const LOCAL_USER_ID = 'local-user'

export const API_PREFIX = '/api'

export const CURRENT_USER_STORAGE_KEY = 'workbeach.current-user'

/** 固定主题「其他」：不可删除；删除其它主题时其专注记录归纳到这里 */
export const OTHER_TOPIC_ID = 'other'
export const OTHER_TOPIC_NAME = '其他'

/** 健康页固定 8 项习惯：id 稳定，便于历史打卡记录关联 */
export const HEALTH_HABITS = [
  { id: 'health-sleep', name: '早睡', icon: 'sleep' },
  { id: 'health-wake', name: '早起', icon: 'wake' },
  { id: 'health-water', name: '喝水', icon: 'water' },
  { id: 'health-skincare', name: '护肤', icon: 'skincare' },
  { id: 'health-footbath', name: '泡脚', icon: 'footbath' },
  { id: 'health-weigh', name: '称重', icon: 'weigh' },
  { id: 'health-exercise', name: '运动', icon: 'exercise' },
  { id: 'health-cooking', name: '做饭', icon: 'cooking' },
] as const

export const HEALTH_HABIT_ID = {
  sleep: 'health-sleep',
  wake: 'health-wake',
  water: 'health-water',
  skincare: 'health-skincare',
  footbath: 'health-footbath',
  weigh: 'health-weigh',
  exercise: 'health-exercise',
  cooking: 'health-cooking',
} as const

/** 每日专注目标的展示默认值（分钟）：当天未显式设置时按此值显示与计算进度，不落库 */
export const FOCUS_GOAL_DEFAULT_MINUTES = 120

export const HEALTH_SLEEP_GOAL_DEFAULT = '23:30'
export const HEALTH_WAKE_TIME_DEFAULT = '09:00'
export const HEALTH_WATER_TARGET_DEFAULT = 1200
export const HEALTH_SLEEP_HOURS_DEFAULT = 7.5

export const SKINCARE_OPTIONS = ['水乳', '面霜', '面膜', '脱毛', '清洁', '美容院'] as const
export const COOKING_OPTIONS = ['早餐', '中餐', '晚餐'] as const
export const EXERCISE_OPTIONS = ['散步', '跑步', '跳操', '游泳', '羽毛球', '爬山', '力量', '其他'] as const
/** 选中「其他」时允许补充填写具体运动类型 */
export const EXERCISE_OTHER = '其他'
