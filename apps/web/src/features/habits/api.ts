import { API_ENDPOINTS, type Habit, type HabitCheckIn } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const habitApi = {
  list: () => apiFetch<Habit[]>(API_ENDPOINTS.habits),
  create: (name: string) =>
    apiFetch<Habit>(API_ENDPOINTS.habits, {
      method: 'POST',
      body: JSON.stringify({ name }),
    }),
  listCheckIns: (date: string) =>
    apiFetch<HabitCheckIn[]>(`${API_ENDPOINTS.habitCheckIns}?date=${date}`),
  toggleCheckIn: (habitId: string, date: string, done: boolean) =>
    apiFetch<HabitCheckIn>(API_ENDPOINTS.habitCheckIns, {
      method: 'POST',
      body: JSON.stringify({ habitId, date, done }),
    }),
}
