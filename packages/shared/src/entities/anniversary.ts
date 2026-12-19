/** 重要纪念日：用户自建的日历锚点，支持每年重复或一次性日期 */
export interface Anniversary {
  id: string
  title: string
  /** YYYY-MM-DD */
  date: string
  /** 每年重复（生日/结婚纪念日等）；false 表示一次性日期 */
  repeatYearly: boolean
  note?: string
  createdAt: string
  updatedAt: string
  userId: string
}
