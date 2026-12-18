import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { habitApi } from '../api'

export function useHabits() {
  return useQuery({
    queryKey: ['habits'],
    queryFn: habitApi.list,
  })
}

export function useHabitCheckIns(date: string) {
  return useQuery({
    queryKey: ['habit-check-ins', date],
    queryFn: () => habitApi.listCheckIns(date),
  })
}

export function useToggleHabitCheckIn() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({
      habitId,
      date,
      done,
    }: {
      habitId: string
      date: string
      done: boolean
    }) => habitApi.toggleCheckIn(habitId, date, done),
    onSuccess: () =>
      client.invalidateQueries({ queryKey: ['habit-check-ins'] }),
  })
}
