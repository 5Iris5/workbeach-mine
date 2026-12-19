export interface LifeCard {
  id: string
  title: string
  /** YYYY-MM-DD，瀑布流卡片上展示的年月日，也是文章日期 */
  date: string
  /** 封面图（本地上传压缩后的 data URL 或外部图片地址）；留空展示占位图 */
  imageUrl?: string
  tags: string[]
  /** 富文本正文 HTML（TipTap 输出） */
  content: string
  createdAt: string
  updatedAt: string
  userId: string
}
