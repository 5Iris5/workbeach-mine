import {
  API_ENDPOINTS,
  type ChatAction,
  type ChatMessage,
  type ChatSession,
  type ChatTurnResponse,
  type DailySummary,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export const chatApi = {
  listSessions: () => apiFetch<ChatSession[]>(API_ENDPOINTS.chatSessions),
  createSession: (title?: string) =>
    apiFetch<ChatSession>(API_ENDPOINTS.chatSessions, {
      method: 'POST',
      body: JSON.stringify({ title }),
    }),
  listMessages: (sessionId: string) =>
    apiFetch<ChatMessage[]>(
      `${API_ENDPOINTS.chat}/messages?sessionId=${encodeURIComponent(sessionId)}`,
    ),
  send: (content: string, sessionId?: string) =>
    apiFetch<ChatTurnResponse>(API_ENDPOINTS.chat, {
      method: 'POST',
      body: JSON.stringify({ content, sessionId }),
    }),
  cancelPending: (id: string) =>
    apiFetch<void>(`${API_ENDPOINTS.chatPendingActions}/${id}`, { method: 'DELETE' }),
  getDailyReview: (date: string) =>
    apiFetch<DailySummary>(`${API_ENDPOINTS.dailyReview}?date=${encodeURIComponent(date)}`),
  undo: (undo: NonNullable<ChatAction['undo']>) =>
    apiFetch<void>(undo.path, {
      method: undo.method,
      body: undo.body ? JSON.stringify(undo.body) : undefined,
    }),
}
