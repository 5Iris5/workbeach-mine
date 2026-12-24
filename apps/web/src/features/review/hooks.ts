import { keepPreviousData, useQuery } from '@tanstack/react-query'
import type { ReviewRange } from '@workbeach/shared'
import {
  fetchDailyReview,
  fetchReviewFocus,
  fetchReviewHealth,
  fetchReviewHeatmap,
  fetchReviewOverview,
  fetchReviewTasks,
} from './api'

const STALE_TIME = 60_000

export function useReviewOverview(range: ReviewRange) {
  return useQuery({
    queryKey: ['review', 'overview', range.period, range.from, range.to],
    queryFn: () => fetchReviewOverview(range),
    staleTime: STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useReviewFocus(range: ReviewRange) {
  return useQuery({
    queryKey: ['review', 'focus', range.period, range.from, range.to],
    queryFn: () => fetchReviewFocus(range),
    staleTime: STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useReviewTasks(range: ReviewRange) {
  return useQuery({
    queryKey: ['review', 'tasks', range.period, range.from, range.to],
    queryFn: () => fetchReviewTasks(range),
    staleTime: STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useReviewHealth(range: ReviewRange) {
  return useQuery({
    queryKey: ['review', 'health', range.period, range.from, range.to],
    queryFn: () => fetchReviewHealth(range),
    staleTime: STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useReviewHeatmap(year: number) {
  return useQuery({
    queryKey: ['review', 'heatmap', year],
    queryFn: () => fetchReviewHeatmap(year),
    staleTime: STALE_TIME,
    placeholderData: keepPreviousData,
  })
}

export function useDailySummary(date: string | null) {
  return useQuery({
    queryKey: ['review', 'daily', date],
    queryFn: () => fetchDailyReview(date as string),
    enabled: Boolean(date),
    staleTime: STALE_TIME,
  })
}
