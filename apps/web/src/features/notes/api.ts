import { API_ENDPOINTS, type Note, type NoteInput, type NoteQuery } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

function toQueryString(query: NoteQuery): string {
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

export const noteApi = {
  list: (query: NoteQuery = {}) =>
    apiFetch<Note[]>(`${API_ENDPOINTS.notes}${toQueryString(query)}`),
  create: (input: NoteInput) =>
    apiFetch<Note>(API_ENDPOINTS.notes, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (id: string, input: NoteInput) =>
    apiFetch<Note>(`${API_ENDPOINTS.notes}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  setPinned: (id: string, pinned: boolean) =>
    apiFetch<Note>(`${API_ENDPOINTS.notes}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned }),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.notes}/${id}`, { method: 'DELETE' }),
}
