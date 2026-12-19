import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { NoteInput, NoteQuery } from '@workbeach/shared'
import { noteApi } from '../api'

const NOTES_KEY = ['notes'] as const

export function useNotes(query: NoteQuery = {}) {
  return useQuery({
    queryKey: [...NOTES_KEY, query],
    queryFn: () => noteApi.list(query),
  })
}

function useInvalidateNotes() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: NOTES_KEY })
}

export function useCreateNote() {
  const invalidate = useInvalidateNotes()
  return useMutation({
    mutationFn: noteApi.create,
    onSuccess: invalidate,
  })
}

export function useUpdateNote() {
  const invalidate = useInvalidateNotes()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: NoteInput }) =>
      noteApi.update(id, input),
    onSuccess: invalidate,
  })
}

export function useSetNotePinned() {
  const invalidate = useInvalidateNotes()
  return useMutation({
    mutationFn: ({ id, pinned }: { id: string; pinned: boolean }) =>
      noteApi.setPinned(id, pinned),
    onSuccess: invalidate,
  })
}

export function useDeleteNote() {
  const invalidate = useInvalidateNotes()
  return useMutation({
    mutationFn: (id: string) => noteApi.remove(id),
    onSuccess: invalidate,
  })
}
