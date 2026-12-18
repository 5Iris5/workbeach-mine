import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { healthApi, type HealthCheckInPayload, type HealthGoalPayload } from './api'

export function useHealthHabits() {
  return useQuery({
    queryKey: ['habits', 'health'],
    queryFn: healthApi.listHabits,
  })
}

export function useHealthCheckIns(from: string, to: string) {
  return useQuery({
    queryKey: ['habit-check-ins', from, to],
    queryFn: () => healthApi.listCheckIns(from, to),
  })
}

export function useSaveHealthCheckIn() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (payload: HealthCheckInPayload) =>
      healthApi.saveCheckIn(payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['habit-check-ins'] })
      void client.invalidateQueries({ queryKey: ['health-goals'] })
    },
  })
}

export function useHealthGoal() {
  return useQuery({
    queryKey: ['health-goals'],
    queryFn: healthApi.getGoal,
  })
}

export function useUpdateHealthGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (payload: HealthGoalPayload) =>
      healthApi.updateGoal(payload),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: ['health-goals'] })
    },
  })
}
