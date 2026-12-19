import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { lifeCardApi, type LifeCardInput, type LifeCardQuery } from './api'

const LIFE_CARDS_KEY = ['lifeCards'] as const

export function useLifeCards(query: LifeCardQuery = {}) {
  return useQuery({
    queryKey: [...LIFE_CARDS_KEY, query],
    queryFn: () => lifeCardApi.list(query),
  })
}

export function useLifeCard(id: string | undefined) {
  return useQuery({
    queryKey: [...LIFE_CARDS_KEY, 'detail', id],
    queryFn: () => lifeCardApi.get(id!),
    enabled: Boolean(id),
  })
}

function useInvalidateLifeCards() {
  const client = useQueryClient()
  return () => client.invalidateQueries({ queryKey: LIFE_CARDS_KEY })
}

export function useCreateLifeCard() {
  const invalidate = useInvalidateLifeCards()
  return useMutation({
    mutationFn: (input: LifeCardInput) => lifeCardApi.create(input),
    onSuccess: invalidate,
  })
}

export function useUpdateLifeCard() {
  const invalidate = useInvalidateLifeCards()
  return useMutation({
    mutationFn: ({ id, input }: { id: string; input: Partial<LifeCardInput> }) =>
      lifeCardApi.update(id, input),
    onSuccess: invalidate,
  })
}

export function useDeleteLifeCard() {
  const invalidate = useInvalidateLifeCards()
  return useMutation({
    mutationFn: (id: string) => lifeCardApi.remove(id),
    onSuccess: invalidate,
  })
}
