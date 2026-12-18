import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { taskApi, type TaskQuery } from '../api'

export function taskKeys(query: TaskQuery = {}) {
  return ['tasks', query] as const
}

export function useTasks(query: TaskQuery = {}) {
  return useQuery({
    queryKey: taskKeys(query),
    queryFn: () => taskApi.list(query),
  })
}

export function useCreateTask() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: taskApi.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useUpdateTaskStatus() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, status }: { id: string; status: 'todo' | 'done' }) =>
      taskApi.updateStatus(id, status),
    onSuccess: () => client.invalidateQueries({ queryKey: ['tasks'] }),
  })
}

export function useDeleteTask() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => taskApi.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['tasks'] }),
  })
}
