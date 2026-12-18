import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { noteApi } from '../api'

export function useNotes(limit?: number) {
  return useQuery({
    queryKey: ['notes', limit ?? null],
    queryFn: () => noteApi.list(limit),
  })
}

export function useCreateNote() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: noteApi.create,
    onSuccess: () => client.invalidateQueries({ queryKey: ['notes'] }),
  })
}

export function useSetNotePinned() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      noteApi.setPinned(id, pinned),
    onSuccess: () => client.invalidateQueries({ queryKey: ['notes'] }),
  })
}
