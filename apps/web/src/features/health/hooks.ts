import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { HEALTH_HABITS } from '@workbeach/shared'
import { healthApi, type HealthCheckInPayload, type HealthGoalPayload } from './api'
import { evaluateTodayCards } from './logic'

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

/** 今日健康打卡进度：与健康页「今日打卡」共用数据源与判定口径 */
export function useTodayHealthProgress(today: string) {
  const checkInsQuery = useHealthCheckIns(today, today)
  const goalQuery = useHealthGoal()
  const goal = goalQuery.data
  const cards = goal
    ? evaluateTodayCards(checkInsQuery.data ?? [], today, goal)
    : []
  return {
    done: cards.filter((card) => card.done).length,
    total: HEALTH_HABITS.length,
  }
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
