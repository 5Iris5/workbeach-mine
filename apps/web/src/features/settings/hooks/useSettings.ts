import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { settingsApi } from '../api'

export function useSettings() {
  return useQuery({
    queryKey: ['settings'],
    queryFn: settingsApi.get,
  })
}

export function useUpdateOffWorkTime() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: settingsApi.updateOffWorkTime,
    onSuccess: () => client.invalidateQueries({ queryKey: ['settings'] }),
  })
}
