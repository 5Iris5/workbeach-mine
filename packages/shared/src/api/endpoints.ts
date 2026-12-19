import { API_PREFIX } from '../constants'

export const API_ENDPOINTS = {
  tasks: `${API_PREFIX}/tasks`,
  chat: `${API_PREFIX}/chat`,
  knowledge: `${API_PREFIX}/knowledge`,
  memory: `${API_PREFIX}/memory`,
  projects: `${API_PREFIX}/projects`,
  learning: `${API_PREFIX}/learning`,
  automation: `${API_PREFIX}/automation`,
  review: `${API_PREFIX}/review`,
  notes: `${API_PREFIX}/notes`,
  schedules: `${API_PREFIX}/schedules`,
  habits: `${API_PREFIX}/habits`,
  habitCheckIns: `${API_PREFIX}/habit-check-ins`,
  healthGoals: `${API_PREFIX}/health-goals`,
  settings: `${API_PREFIX}/settings`,
  moods: `${API_PREFIX}/moods`,
  focusSessions: `${API_PREFIX}/focus-sessions`,
  focusGoals: `${API_PREFIX}/focus-goals`,
  focusTopics: `${API_PREFIX}/focus-topics`,
  lifeCards: `${API_PREFIX}/life-cards`,
} as const
