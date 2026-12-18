import { useCallback, useEffect, useState, type ReactNode } from 'react'
import {
  TimerContext,
  type TimerContextValue,
  type TimerState,
} from './timer-context'

const STORAGE_KEY = 'workbeach.focus-timer'
const DEFAULT_DURATION = 25

const initialState: TimerState = {
  status: 'idle',
  phase: 'focus',
  topicId: null,
  durationMinutes: DEFAULT_DURATION,
  durationMode: 'default',
  pausedMs: 0,
  endsAt: null,
  startedAt: null,
  pausedAt: null,
}

function readState(): TimerState {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY)
    if (!raw) return initialState
    const parsed = JSON.parse(raw) as TimerState
    return { ...initialState, ...parsed }
  } catch {
    return initialState
  }
}

function writeState(state: TimerState): void {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(state))
  } catch {
    // 本地缓存失败不应影响计时
  }
}

export function TimerProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<TimerState>(readState)
  const [, setTick] = useState(0)

  useEffect(() => {
    writeState(state)
  }, [state])

  useEffect(() => {
    const timer = window.setInterval(() => setTick((value) => value + 1), 1000)
    return () => window.clearInterval(timer)
  }, [])

  // 多标签页同步：另一个标签改动计时状态时跟进
  useEffect(() => {
    const onStorage = (event: StorageEvent) => {
      if (event.key === STORAGE_KEY) setState(readState())
    }
    window.addEventListener('storage', onStorage)
    return () => window.removeEventListener('storage', onStorage)
  }, [])

  // 每秒 tick 触发重算；运行中按 endsAt 绝对时间戳算，避免后台节流漂移
  let remainingMs = state.durationMinutes * 60_000
  if (state.status === 'running' && state.endsAt !== null) {
    remainingMs = Math.max(0, state.endsAt - Date.now())
  } else if (state.status === 'paused') {
    remainingMs = Math.max(0, state.durationMinutes * 60_000 - state.pausedMs)
  }

  const start = useCallback(
    (input: {
      topicId: string
      durationMinutes: number
      durationMode: TimerState['durationMode']
    }) => {
      setState({
        status: 'running',
        phase: 'focus',
        topicId: input.topicId,
        durationMinutes: input.durationMinutes,
        durationMode: input.durationMode,
        pausedMs: 0,
        endsAt: Date.now() + input.durationMinutes * 60_000,
        startedAt: new Date().toISOString(),
        pausedAt: null,
      })
    },
    [],
  )

  const pause = useCallback(() => {
    setState((current) => {
      if (current.status !== 'running' || current.endsAt === null) return current
      const elapsed =
        current.durationMinutes * 60_000 - (current.endsAt - Date.now())
      return {
        ...current,
        status: 'paused',
        endsAt: null,
        pausedMs: Math.max(0, elapsed),
        pausedAt: Date.now(),
      }
    })
  }, [])

  const resume = useCallback(() => {
    setState((current) => {
      if (current.status !== 'paused') return current
      const remaining = current.durationMinutes * 60_000 - current.pausedMs
      return {
        ...current,
        status: 'running',
        endsAt: Date.now() + remaining,
        pausedAt: null,
      }
    })
  }, [])

  const abandon = useCallback(() => {
    setState(initialState)
    return state
  }, [state])

  const complete = useCallback(() => {
    setState(initialState)
    return state
  }, [state])

  const clear = useCallback(() => setState(initialState), [])

  const value: TimerContextValue = {
    state,
    remainingMs,
    start,
    pause,
    resume,
    abandon,
    complete,
    clear,
  }

  return <TimerContext.Provider value={value}>{children}</TimerContext.Provider>
}
