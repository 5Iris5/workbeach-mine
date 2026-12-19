import { API_ENDPOINTS, type LifeCard } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export interface LifeCardQuery {
  q?: string
  tag?: string
  date?: string
  from?: string
  to?: string
  limit?: number
}

export interface LifeCardInput {
  title: string
  date: string
  imageUrl?: string | null
  tags: string[]
  content: string
}

function toQueryString(query: LifeCardQuery): string {
  const params = new URLSearchParams()
  if (query.q?.trim()) params.set('q', query.q.trim())
  if (query.tag) params.set('tag', query.tag)
  if (query.date) params.set('date', query.date)
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  if (query.limit && query.limit > 0) params.set('limit', String(query.limit))
  const value = params.toString()
  return value ? `?${value}` : ''
}

export const lifeCardApi = {
  list: (query: LifeCardQuery = {}) =>
    apiFetch<LifeCard[]>(`${API_ENDPOINTS.lifeCards}${toQueryString(query)}`),
  get: (id: string) => apiFetch<LifeCard>(`${API_ENDPOINTS.lifeCards}/${id}`),
  create: (input: LifeCardInput) =>
    apiFetch<LifeCard>(API_ENDPOINTS.lifeCards, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (id: string, input: Partial<LifeCardInput>) =>
    apiFetch<LifeCard>(`${API_ENDPOINTS.lifeCards}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.lifeCards}/${id}`, { method: 'DELETE' }),
}
