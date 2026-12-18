import {
  API_ENDPOINTS,
  type FocusGoal,
  type FocusSession,
  type FocusSummary,
  type FocusTopic,
  type PaginatedResponse,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export interface FocusSessionQuery {
  from?: string
  to?: string
  status?: FocusSession['status']
  topicId?: string
  page?: number
  pageSize?: number
}

function toQueryString(query: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams()
  for (const [key, value] of Object.entries(query)) {
    if (value !== undefined && value !== '') params.set(key, String(value))
  }
  const value = params.toString()
  return value ? `?${value}` : ''
}

export const focusApi = {
  summary: (date: string, period: FocusSummary['period'] = 'day', topicId?: string) =>
    apiFetch<FocusSummary>(
      `${API_ENDPOINTS.focusSessions}/summary${toQueryString({ date, period, topicId })}`,
    ),
  list: (query: FocusSessionQuery = {}) =>
    apiFetch<PaginatedResponse<FocusSession>>(
      `${API_ENDPOINTS.focusSessions}${toQueryString({
        from: query.from,
        to: query.to,
        status: query.status,
        topicId: query.topicId,
        page: query.page,
        pageSize: query.pageSize,
      })}`,
    ),
  create: (input: {
    topicId: string
    durationMinutes: number
    durationMode: FocusSession['durationMode']
    startedAt: string
    endedAt: string
    taskId?: string
    status?: FocusSession['status']
  }) =>
    apiFetch<FocusSession>(API_ENDPOINTS.focusSessions, {
      method: 'POST',
      body: JSON.stringify(input),
    }),

  goal: (date: string) =>
    apiFetch<FocusGoal | null>(
      `${API_ENDPOINTS.focusGoals}${toQueryString({ date })}`,
    ),
  saveGoal: (date: string, targetMinutes: number) =>
    apiFetch<FocusGoal>(`${API_ENDPOINTS.focusGoals}/${date}`, {
      method: 'PUT',
      body: JSON.stringify({ targetMinutes }),
    }),

  topics: () => apiFetch<FocusTopic[]>(API_ENDPOINTS.focusTopics),
  createTopic: (input: { name: string; color?: string; sortOrder?: number }) =>
    apiFetch<FocusTopic>(API_ENDPOINTS.focusTopics, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  updateTopic: (
    id: string,
    input: { name?: string; color?: string; sortOrder?: number },
  ) =>
    apiFetch<FocusTopic>(`${API_ENDPOINTS.focusTopics}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  deleteTopic: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.focusTopics}/${id}`, { method: 'DELETE' }),
}
