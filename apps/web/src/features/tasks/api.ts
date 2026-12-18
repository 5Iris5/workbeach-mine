import {
  API_ENDPOINTS,
  type Task,
  type TaskCategory,
  type TaskCycle,
  type TaskStatus,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export interface TaskQuery {
  focusDate?: string
  status?: TaskStatus
  category?: TaskCategory
  categories?: TaskCategory[]
  from?: string
  to?: string
  cycle?: TaskCycle
}

function toQueryString(query: TaskQuery): string {
  const params = new URLSearchParams()
  if (query.focusDate) params.set('focusDate', query.focusDate)
  if (query.status) params.set('status', query.status)
  if (query.category) params.set('category', query.category)
  if (query.categories?.length) {
    params.set('categories', query.categories.join(','))
  }
  if (query.from) params.set('from', query.from)
  if (query.to) params.set('to', query.to)
  if (query.cycle) params.set('cycle', query.cycle)
  const value = params.toString()
  return value ? `?${value}` : ''
}

export const taskApi = {
  list: (query: TaskQuery = {}) =>
    apiFetch<Task[]>(`${API_ENDPOINTS.tasks}${toQueryString(query)}`),
  create: (input: {
    title: string
    category?: TaskCategory
    focusDate?: string
    cycle?: TaskCycle
  }) =>
    apiFetch<Task>(API_ENDPOINTS.tasks, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateStatus: (id: string, status: TaskStatus) =>
    apiFetch<Task>(`${API_ENDPOINTS.tasks}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ status }),
    }),
  update: (
    id: string,
    input: { status?: TaskStatus; cycle?: TaskCycle; focusDate?: string },
  ) =>
    apiFetch<Task>(`${API_ENDPOINTS.tasks}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.tasks}/${id}`, { method: 'DELETE' }),
}
