import { API_PREFIX } from '@workbeach/shared'

/**
 * 渐进式切换白名单：列出的端点前缀不再由 MSW 拦截，直接经 Vite 代理打到 FastAPI。
 * 每完成一个模块的后端接入，就把对应前缀加入这里；其余端点继续走 mock。
 * 设置 VITE_USE_MOCK=false 可整体关闭 MSW（全量走真后端，需所有端点均已实现）。
 */
export const REAL_BACKEND_PREFIXES = [
  `${API_PREFIX}/tasks`,
  `${API_PREFIX}/schedules`,
  `${API_PREFIX}/notes`,
  `${API_PREFIX}/moods`,
  `${API_PREFIX}/settings`,
  `${API_PREFIX}/habits`,
  `${API_PREFIX}/habit-check-ins`,
  `${API_PREFIX}/health-goals`,
  `${API_PREFIX}/focus-sessions`,
  `${API_PREFIX}/focus-goals`,
  `${API_PREFIX}/focus-topics`,
  `${API_PREFIX}/annual-goals`,
  `${API_PREFIX}/anniversaries`,
  `${API_PREFIX}/life-cards`,
  `${API_PREFIX}/chat`,
  `${API_PREFIX}/review`,
  `${API_PREFIX}/automation`,
  `${API_PREFIX}/automation-runs`,
] as const

export function isRealBackendPath(path: string): boolean {
  const cleanPath = path.split('?')[0]
  return REAL_BACKEND_PREFIXES.some(
    (prefix) => cleanPath === prefix || cleanPath.startsWith(`${prefix}/`),
  )
}

export function shouldUseMock(): boolean {
  return import.meta.env.VITE_USE_MOCK !== 'false'
}
