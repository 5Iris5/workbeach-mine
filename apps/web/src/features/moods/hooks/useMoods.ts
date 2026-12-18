import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { MoodEntry } from '@workbeach/shared'
import { moodApi } from '../api'

export function useMood(date: string) {
  return useQuery({
    queryKey: ['moods', date],
    queryFn: () => moodApi.getByDate(date),
    enabled: Boolean(date),
  })
}

export function useSetMood() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ date, mood }: { date: string; mood: MoodEntry['mood'] }) =>
      moodApi.setByDate(date, mood),
    onSuccess: (entry) => {
      client.setQueryData(['moods', entry.date], entry)
    },
  })
}
