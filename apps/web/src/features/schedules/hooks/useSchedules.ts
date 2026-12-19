import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { scheduleApi, type ScheduleQuery } from '../api'

export function useSchedules(query: ScheduleQuery = {}) {
  return useQuery({
    queryKey: ['schedules', query],
    queryFn: () => scheduleApi.list(query),
  })
}

export function useCreateSchedule() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: scheduleApi.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['schedules'] }),
  })
}

export function useSetScheduleDone() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, done }: { id: string; done: boolean }) =>
      scheduleApi.setDone(id, done),
    onSuccess: () => client.invalidateQueries({ queryKey: ['schedules'] }),
  })
}

export function useDeleteSchedule() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => scheduleApi.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['schedules'] }),
  })
}
