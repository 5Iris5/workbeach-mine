import { API_ENDPOINTS, type UserSettings } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const settingsApi = {
  get: () => apiFetch<UserSettings>(API_ENDPOINTS.settings),
  updateOffWorkTime: (offWorkTime: string) =>
    apiFetch<UserSettings>(API_ENDPOINTS.settings, {
      method: 'PATCH',
      body: JSON.stringify({ offWorkTime }),
    }),
}
