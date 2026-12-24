import {
  API_ENDPOINTS,
  type Habit,
  type HabitCheckIn,
  type HealthGoal,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export interface HealthCheckInPayload {
  habitId: string
  date: string
  done: boolean
  checkedInAt?: string | null
  waterMl?: number | null
  selectedItems?: string[] | null
  weightKg?: number | null
  exerciseTypes?: string[] | null
  exerciseMinutes?: number | null
  afterExerciseWeightKg?: number | null
  reason?: string | null
}

export type HealthGoalPayload = Partial<
  Pick<
    HealthGoal,
    | 'sleepTime'
    | 'wakeTime'
    | 'waterTargetMl'
    | 'startWeightKg'
    | 'targetWeightKg'
    | 'exerciseWeightKg'
  >
>

export const healthApi = {
  listHabits: () =>
    apiFetch<Habit[]>(`${API_ENDPOINTS.habits}?domain=health`),
  listCheckIns: (from: string, to: string) =>
    apiFetch<HabitCheckIn[]>(
      `${API_ENDPOINTS.habitCheckIns}?from=${from}&to=${to}`,
    ),
  saveCheckIn: (payload: HealthCheckInPayload) =>
    apiFetch<HabitCheckIn>(API_ENDPOINTS.habitCheckIns, {
      method: 'POST',
      body: JSON.stringify(payload),
    }),
  getGoal: () => apiFetch<HealthGoal | null>(API_ENDPOINTS.healthGoals),
  updateGoal: (payload: HealthGoalPayload) =>
    apiFetch<HealthGoal>(API_ENDPOINTS.healthGoals, {
      method: 'PATCH',
      body: JSON.stringify(payload),
    }),
}
