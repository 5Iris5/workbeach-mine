import { describe, expect, it } from 'vitest'
import { isRealBackendPath, REAL_BACKEND_PREFIXES } from './backend-routing'

describe('渐进式后端切换白名单', () => {
  it('今日模块端点全部打到 FastAPI', () => {
    const todayPaths = [
      '/api/tasks',
      '/api/tasks/123',
      '/api/schedules?date=2026-12-22',
      '/api/moods/2026-12-22',
      '/api/notes?limit=10',
      '/api/settings',
      '/api/habits?domain=health',
      '/api/habit-check-ins',
      '/api/health-goals',
      '/api/focus-sessions/summary?date=2026-12-22',
      '/api/focus-topics',
    ]
    for (const path of todayPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('专注模块端点全部打到 FastAPI', () => {
    const focusPaths = [
      '/api/tasks?cycle=week&categories=study&from=2026-12-21&to=2026-12-27',
      '/api/focus-sessions?from=2026-12-22&to=2026-12-22&status=completed',
      '/api/focus-sessions/summary?date=2026-12-22&period=week',
      '/api/focus-goals?date=2026-12-22',
      '/api/focus-goals/2026-12-22',
      '/api/focus-topics',
      '/api/focus-topics/other',
    ]
    for (const path of focusPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('健康模块端点全部打到 FastAPI', () => {
    const healthPaths = [
      '/api/habits?domain=health',
      '/api/habit-check-ins?from=2026-12-01&to=2026-12-31',
      '/api/habit-check-ins',
      '/api/health-goals',
    ]
    for (const path of healthPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('日历模块端点全部打到 FastAPI', () => {
    const calendarPaths = [
      '/api/annual-goals',
      '/api/annual-goals?year=2026',
      '/api/annual-goals/123',
      '/api/anniversaries',
      '/api/anniversaries/123',
    ]
    for (const path of calendarPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('生活模块端点全部打到 FastAPI', () => {
    const lifePaths = [
      '/api/life-cards',
      '/api/life-cards?q=午后&tag=日常',
      '/api/life-cards/123',
    ]
    for (const path of lifePaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('灵感模块端点全部打到 FastAPI', () => {
    const inspirationPaths = [
      '/api/notes',
      '/api/notes?q=灵感&tag=想法&limit=10',
      '/api/notes/123',
    ]
    for (const path of inspirationPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('聊天模块端点全部打到 FastAPI（含撤销与日报、自动化）', () => {
    const chatPaths = [
      '/api/chat',
      '/api/chat/sessions',
      '/api/chat/messages?sessionId=abc',
      '/api/chat/pending-actions/123',
      '/api/review/daily?date=2026-12-22',
      '/api/automation',
      '/api/automation/123',
      '/api/automation-runs',
    ]
    for (const path of chatPaths) {
      expect(isRealBackendPath(path), path).toBe(true)
    }
  })

  it('尚未接入的模块继续由 MSW 拦截', () => {
    const pendingPaths = [
      '/api/knowledge',
      '/api/memory',
      '/api/projects',
      '/api/learning',
    ]
    for (const path of pendingPaths) {
      expect(isRealBackendPath(path), path).toBe(false)
    }
  })

  it('前缀匹配不会误伤同前缀之外的路径', () => {
    expect(isRealBackendPath('/api/tasks-extra')).toBe(false)
    expect(REAL_BACKEND_PREFIXES.length).toBeGreaterThan(0)
  })
})
