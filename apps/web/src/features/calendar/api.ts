import {
  API_ENDPOINTS,
  type AnnualGoal,
  type AnnualGoalBlock,
  type Anniversary,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const annualGoalApi = {
  list: (year?: number) =>
    apiFetch<AnnualGoal[]>(
      `${API_ENDPOINTS.annualGoals}${year ? `?year=${year}` : ''}`,
    ),
  create: (input: { year: number; blocks: AnnualGoalBlock[] }) =>
    apiFetch<AnnualGoal>(API_ENDPOINTS.annualGoals, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (id: string, input: { blocks: AnnualGoalBlock[] }) =>
    apiFetch<AnnualGoal>(`${API_ENDPOINTS.annualGoals}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.annualGoals}/${id}`, { method: 'DELETE' }),
}

export const anniversaryApi = {
  list: () => apiFetch<Anniversary[]>(API_ENDPOINTS.anniversaries),
  create: (input: {
    title: string
    date: string
    repeatYearly: boolean
    note?: string | null
  }) =>
    apiFetch<Anniversary>(API_ENDPOINTS.anniversaries, {
      method: 'POST',
      body: JSON.stringify(input),
    }),
  update: (
    id: string,
    input: {
      title?: string
      date?: string
      repeatYearly?: boolean
      note?: string | null
    },
  ) =>
    apiFetch<Anniversary>(`${API_ENDPOINTS.anniversaries}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify(input),
    }),
  remove: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.anniversaries}/${id}`, { method: 'DELETE' }),
}
