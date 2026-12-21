/** 后期 fetch_and_store handler 的抓取入库落点，sourceUrl/fetchedAt/excerpt 为可选超集字段 */
export interface KnowledgeItem {
  id: string
  title: string
  content: string
  source: string
  createdAt: string
  updatedAt: string
  userId: string
  sourceUrl?: string
  fetchedAt?: string
  excerpt?: string
}
