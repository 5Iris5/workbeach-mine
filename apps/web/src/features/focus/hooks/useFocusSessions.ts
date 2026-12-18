import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { FocusTopic } from '@workbeach/shared'
import { focusApi, type FocusSessionQuery } from '../api'

export function focusKeys(date: string) {
  return ['focus-sessions', date] as const
}

/** Today 底卡与学习页当日汇总：走 summary，不再拉列表自算（列表已分页） */
export function useFocusSummary(date: string, period: 'day' | 'week' | 'month' = 'day') {
  return useQuery({
    queryKey: ['focus-summary', date, period],
    queryFn: () => focusApi.summary(date, period),
  })
}

export function useFocusSessions(query: FocusSessionQuery = {}) {
  return useQuery({
    queryKey: ['focus-sessions', 'list', query],
    queryFn: () => focusApi.list(query),
  })
}

export function useCreateFocusSession() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: focusApi.create,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['focus-sessions'] })
      void client.invalidateQueries({ queryKey: ['focus-summary'] })
    },
  })
}

export function useFocusGoal(date: string) {
  return useQuery({
    queryKey: ['focus-goal', date],
    queryFn: () => focusApi.goal(date),
  })
}

export function useSaveFocusGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ date, targetMinutes }: { date: string; targetMinutes: number }) =>
      focusApi.saveGoal(date, targetMinutes),
    onSuccess: () => client.invalidateQueries({ queryKey: ['focus-goal'] }),
  })
}

export function useFocusTopics() {
  return useQuery({
    queryKey: ['focus-topics'],
    queryFn: () => focusApi.topics(),
  })
}

export function useCreateFocusTopic() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: focusApi.createTopic,
    onSuccess: () => client.invalidateQueries({ queryKey: ['focus-topics'] }),
  })
}

export function useUpdateFocusTopic() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Partial<Pick<FocusTopic, 'name' | 'color' | 'sortOrder'>>
    }) => focusApi.updateTopic(id, input),
    onSuccess: () => client.invalidateQueries({ queryKey: ['focus-topics'] }),
  })
}

export function useDeleteFocusTopic() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: focusApi.deleteTopic,
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['focus-topics'] })
      void client.invalidateQueries({ queryKey: ['focus-sessions'] })
      void client.invalidateQueries({ queryKey: ['focus-summary'] })
    },
  })
}
