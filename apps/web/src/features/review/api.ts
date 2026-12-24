import { API_ENDPOINTS } from '@workbeach/shared'
import type {
  DailySummary,
  ReviewFocus,
  ReviewHealth,
  ReviewHeatmap,
  ReviewOverview,
  ReviewRange,
  ReviewTasks,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

function rangeQuery(range: ReviewRange): string {
  if (range.period === 'custom') {
    return `period=custom&from=${encodeURIComponent(range.from)}&to=${encodeURIComponent(range.to)}`
  }
  const anchor = range.from
  return `period=${range.period}&date=${encodeURIComponent(anchor)}`
}

export function fetchReviewOverview(range: ReviewRange) {
  return apiFetch<ReviewOverview>(`${API_ENDPOINTS.reviewOverview}?${rangeQuery(range)}`)
}

export function fetchReviewFocus(range: ReviewRange) {
  return apiFetch<ReviewFocus>(`${API_ENDPOINTS.reviewFocus}?${rangeQuery(range)}`)
}

export function fetchReviewTasks(range: ReviewRange) {
  return apiFetch<ReviewTasks>(`${API_ENDPOINTS.reviewTasks}?${rangeQuery(range)}`)
}

export function fetchReviewHealth(range: ReviewRange) {
  return apiFetch<ReviewHealth>(`${API_ENDPOINTS.reviewHealth}?${rangeQuery(range)}`)
}

export function fetchReviewHeatmap(year: number) {
  return apiFetch<ReviewHeatmap>(`${API_ENDPOINTS.reviewHeatmap}?year=${year}`)
}

export function fetchDailyReview(date: string) {
  return apiFetch<DailySummary>(`${API_ENDPOINTS.dailyReview}?date=${encodeURIComponent(date)}`)
}
