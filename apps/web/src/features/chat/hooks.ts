import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { ChatAction } from '@workbeach/shared'
import { chatApi } from './api'

const SESSIONS_KEY = ['chat-sessions'] as const
const MESSAGES_KEY = ['chat-messages'] as const
const RELATED_KEYS = [
  ['tasks'],
  ['schedules'],
  ['notes'],
  ['moods'],
  ['habit-check-ins'],
  ['habits'],
  ['automation'],
  ['daily-review'],
] as const

function useSyncRelated() {
  const client = useQueryClient()
  return () => {
    void client.invalidateQueries({ queryKey: SESSIONS_KEY })
    void client.invalidateQueries({ queryKey: MESSAGES_KEY })
    for (const key of RELATED_KEYS) {
      void client.invalidateQueries({ queryKey: key })
    }
  }
}

export function useChatSessions() {
  return useQuery({
    queryKey: SESSIONS_KEY,
    queryFn: chatApi.listSessions,
  })
}

export function useCreateChatSession() {
  const sync = useSyncRelated()
  return useMutation({
    mutationFn: chatApi.createSession,
    onSuccess: sync,
  })
}

export function useChatMessages(sessionId?: string) {
  return useQuery({
    queryKey: [...MESSAGES_KEY, sessionId ?? 'none'],
    queryFn: () => chatApi.listMessages(sessionId!),
    enabled: Boolean(sessionId),
  })
}

export function useSendChatMessage() {
  const sync = useSyncRelated()
  return useMutation({
    mutationFn: ({ content, sessionId }: { content: string; sessionId?: string }) =>
      chatApi.send(content, sessionId),
    onSuccess: sync,
  })
}

export function useUndoChatAction() {
  const sync = useSyncRelated()
  return useMutation({
    mutationFn: (undo: NonNullable<ChatAction['undo']>) => chatApi.undo(undo),
    onSuccess: sync,
  })
}

export function useCancelPendingAction() {
  const sync = useSyncRelated()
  return useMutation({
    mutationFn: chatApi.cancelPending,
    onSuccess: sync,
  })
}
