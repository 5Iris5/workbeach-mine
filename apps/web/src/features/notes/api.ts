import { API_ENDPOINTS, type Note } from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const noteApi = {
  list: (limit?: number) =>
    apiFetch<Note[]>(
      `${API_ENDPOINTS.notes}${limit ? `?limit=${limit}` : ''}`,
    ),
  create: (content: string) =>
    apiFetch<Note>(API_ENDPOINTS.notes, {
      method: 'POST',
      body: JSON.stringify({ content }),
    }),
  setPinned: (id: string, pinned: boolean) =>
    apiFetch<Note>(`${API_ENDPOINTS.notes}/${id}`, {
      method: 'PATCH',
      body: JSON.stringify({ pinned }),
    }),
}
