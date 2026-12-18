import { createContext, useContext } from 'react'
import type { FocusDurationMode } from '@workbeach/shared'

export type TimerStatus = 'idle' | 'running' | 'paused'
export type TimerPhase = 'focus' | 'shortBreak'

export interface TimerState {
  status: TimerStatus
  phase: TimerPhase
  topicId: string | null
  durationMinutes: number
  durationMode: FocusDurationMode
  /** 本轮累计暂停毫秒 */
  pausedMs: number
  /** 运行中的结束时间戳；暂停时为 null */
  endsAt: number | null
  /** 本轮开始时刻 ISO */
  startedAt: string | null
  /** 暂停开始时间戳 */
  pausedAt: number | null
}

export interface TimerContextValue {
  state: TimerState
  /** 剩余毫秒，随每秒 tick 更新 */
  remainingMs: number
  start: (input: {
    topicId: string
    durationMinutes: number
    durationMode: FocusDurationMode
  }) => void
  pause: () => void
  resume: () => void
  /** 放弃本轮，返回该轮信息供调用方决定是否落库 */
  abandon: () => TimerState
  /** 完成本轮，返回该轮信息供调用方落库 */
  complete: () => TimerState
  clear: () => void
}

export const TimerContext = createContext<TimerContextValue | null>(null)

export function useTimer(): TimerContextValue {
  const value = useContext(TimerContext)
  if (!value) throw new Error('useTimer must be used within TimerProvider')
  return value
}
