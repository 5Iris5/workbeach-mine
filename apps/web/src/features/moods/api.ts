import { API_ENDPOINTS, type MoodEntry } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const moodApi = {
  getByDate: (date: string) =>
    apiFetch<MoodEntry | null>(
      `${API_ENDPOINTS.moods}?date=${encodeURIComponent(date)}`,
    ),
  setByDate: (date: string, mood: MoodEntry['mood']) =>
    apiFetch<MoodEntry>(`${API_ENDPOINTS.moods}/${encodeURIComponent(date)}`, {
      method: 'PUT',
      body: JSON.stringify({ mood }),
    }),
}
