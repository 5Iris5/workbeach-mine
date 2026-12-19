import {
  API_ENDPOINTS,
  type Schedule,
  type ScheduleCategory,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export interface ScheduleQuery {
  date?: string
  from?: string
  to?: string
  categories?: ScheduleCategory[]
}

function toQueryString(query: ScheduleQuery): string {
  const params = new URLSearchParams()
  if (query.date) params.set('date', query.date)
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  if (query.categories?.length) {
    params.set('categories', query.categories.join(','))
  }
  const value = params.toString()
  return value ? `?${value}` : ''
}

export const scheduleApi = {
  list: (query: ScheduleQuery = {}) =>
    apiFetch<Schedule[]>(`${API_ENDPOINTS.schedules}${toQueryString(query)}`),
  create: (input: {
    title: string
    date: string
    startTime?: string
    endTime?: string
    allDay?: boolean
    category?: Schedule['category']
  }) =>
    apiFetch<Schedule>(API_ENDPOINTS.schedules, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  setDone: (id: string, done: boolean) =>
    apiFetch<Schedule>(`${API_ENDPOINTS.schedules}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ done }),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.schedules}/${id}`, { method: 'DELETE' }),
}
