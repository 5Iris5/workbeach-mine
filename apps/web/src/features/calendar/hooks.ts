import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { anniversaryApi, annualGoalApi } from './api'

const GOALS_KEY = ['annual-goals'] as const
const ANNIVERSARIES_KEY = ['anniversaries'] as const

export function useAnnualGoals(year?: number) {
  return useQuery({
    queryKey: [...GOALS_KEY, year ?? 'all'],
    queryFn: () => annualGoalApi.list(year),
  })
}

export function useCreateAnnualGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: annualGoalApi.create,
    onSuccess: () => void client.invalidateQueries({ queryKey: GOALS_KEY }),
  })
}

export function useUpdateAnnualGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Parameters<typeof annualGoalApi.update>[1]
    }) => annualGoalApi.update(id, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: GOALS_KEY }),
  })
}

export function useDeleteAnnualGoal() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => annualGoalApi.remove(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: GOALS_KEY }),
  })
}

export function useAnniversaries() {
  return useQuery({
    queryKey: ANNIVERSARIES_KEY,
    queryFn: anniversaryApi.list,
  })
}

export function useCreateAnniversary() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: anniversaryApi.create,
    onSuccess: () => void client.invalidateQueries({ queryKey: ANNIVERSARIES_KEY }),
  })
}

export function useUpdateAnniversary() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      id,
      input,
    }: {
      id: string
      input: Parameters<typeof anniversaryApi.update>[1]
    }) => anniversaryApi.update(id, input),
    onSuccess: () => void client.invalidateQueries({ queryKey: ANNIVERSARIES_KEY }),
  })
}

export function useDeleteAnniversary() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => anniversaryApi.remove(id),
    onSuccess: () => void client.invalidateQueries({ queryKey: ANNIVERSARIES_KEY }),
  })
}
