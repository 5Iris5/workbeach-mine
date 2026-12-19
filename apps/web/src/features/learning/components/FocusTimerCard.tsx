import { useEffect, useMemo, useRef, useState } from 'react'
import type { FocusDurationMode } from '@workbeach/shared'
import { Pencil } from 'lucide-react'
import {
  useCreateFocusSession,
  useFocusGoal,
  useFocusSummary,
  useFocusTopics,
  useSaveFocusGoal,
} from '../../focus/hooks/useFocusSessions'
import { useTimer } from '../../focus/timer/timer-context'

interface FocusTimerCardProps {
  date: string
  readOnly: boolean
}

function formatClock(ms: number): string {
  const total = Math.ceil(ms / 1000)
  return `${String(Math.floor(total / 60)).padStart(2, '0')}:${String(total % 60).padStart(2, '0')}`
}

export function FocusTimerCard({ date, readOnly }: FocusTimerCardProps) {
  const { state, remainingMs, start, pause, resume, abandon, complete } = useTimer()
  const topicsQuery = useFocusTopics()
  const goalQuery = useFocusGoal(date)
  const summaryQuery = useFocusSummary(date)
  const createSession = useCreateFocusSession()
  const saveGoal = useSaveFocusGoal()

  const topics = useMemo(() => topicsQuery.data ?? [], [topicsQuery.data])
  const [topicId, setTopicId] = useState<string>('')
  const [mode, setMode] = useState<FocusDurationMode>('default')
  const [customMinutes, setCustomMinutes] = useState(25)
  const [goalDraft, setGoalDraft] = useState('')
  const [editingGoal, setEditingGoal] = useState(false)
  const goalInputRef = useRef<HTMLInputElement>(null)

  useEffect(() => {
    if (topics.length === 0) return
    // 默认选第一个；若当前选中的主题已被删除，自动切回第一个
    if (!topics.some((topic) => topic.id === topicId)) {
      setTopicId(topics[0].id)
    }
  }, [topics, topicId])

  useEffect(() => {
    const value = goalQuery.data?.targetMinutes
    setGoalDraft(value === undefined || value === null ? '0' : String(value))
  }, [goalQuery.data])

  const activeMinutes = state.status === 'idle' ? (mode === 'default' ? 25 : customMinutes) : state.durationMinutes
  const progress = useMemo(() => {
    const target = goalQuery.data?.targetMinutes
    if (!target || target <= 0) return null
    return Math.min(100, Math.round(((summaryQuery.data?.totalMinutes ?? 0) / target) * 100))
  }, [goalQuery.data, summaryQuery.data])

  // 倒计时归零：落库一条完成记录并重置计时器（只触发一次）
  useEffect(() => {
    if (state.status === 'running' && remainingMs === 0 && state.topicId) {
      const finished = complete()
      createSession.mutate({
        topicId: finished.topicId!,
        durationMinutes: finished.durationMinutes,
        durationMode: finished.durationMode,
        startedAt: finished.startedAt!,
        endedAt: new Date().toISOString(),
        status: 'completed',
      })
    }
  }, [remainingMs, state.status, state.topicId, complete, createSession])

  function handleStart() {
    if (!topicId) return
    const duration = mode === 'default' ? 25 : Math.max(1, Math.round(customMinutes))
    start({ topicId, durationMinutes: duration, durationMode: mode })
  }

  function handleTopicChange(nextId: string) {
    if (state.status !== 'idle') {
      // 换主题即结束当前番茄：按放弃落库并重置
      const stopped = abandon()
      createSession.mutate({
        topicId: stopped.topicId!,
        durationMinutes: stopped.durationMinutes,
        durationMode: stopped.durationMode,
        startedAt: stopped.startedAt!,
        endedAt: new Date().toISOString(),
        status: 'abandoned',
      })
    }
    setTopicId(nextId)
  }

  function handleAbandon() {
    const stopped = abandon()
    createSession.mutate({
      topicId: stopped.topicId!,
      durationMinutes: stopped.durationMinutes,
      durationMode: stopped.durationMode,
      startedAt: stopped.startedAt!,
      endedAt: new Date().toISOString(),
      status: 'abandoned',
    })
  }

  function handleGoalBlur() {
    setEditingGoal(false)
    const value = Number(goalDraft)
    const current = goalQuery.data?.targetMinutes ?? 0
    if (!Number.isFinite(value) || value < 0 || Math.round(value) === current) return
    saveGoal.mutate({ date, targetMinutes: Math.round(value) })
  }

  function startEditGoal() {
    if (readOnly) return
    setEditingGoal(true)
    window.setTimeout(() => goalInputRef.current?.select(), 0)
  }

  return (
    <section className="panel timer-card">
      <header className="panel-head">
        <h2 className="panel-title">今日学习时间</h2>
        {readOnly && <span className="readonly-tag">只读</span>}
      </header>

      <div className="timer-main">
        <div className="timer-clock-col">
          <div className="timer-clock" aria-live="off">
            {formatClock(remainingMs)}
          </div>
          <div className="timer-phase">
            {state.status === 'idle' ? `本轮 ${activeMinutes} 分钟` : state.status === 'paused' ? '已暂停' : '专注中'}
          </div>

          <div className="timer-actions">
            {state.status === 'idle' ? (
              <button
                type="button"
                className="primary-btn timer-start"
                disabled={readOnly || !topicId}
                onClick={handleStart}
              >
                开始专注
              </button>
            ) : (
              <>
                <button
                  type="button"
                  className="primary-btn timer-start"
                  onClick={state.status === 'running' ? pause : resume}
                >
                  {state.status === 'running' ? '暂停' : '继续'}
                </button>
                <button type="button" className="text-action danger" onClick={handleAbandon}>放弃</button>
              </>
            )}
          </div>
        </div>

        <div className="timer-setup">
          <div className="field-label">
            学习标签
            <div className="topic-picker">
              {topics.map((topic) => (
                <button
                  key={topic.id}
                  type="button"
                  className={`topic-chip${topic.id === (state.status === 'idle' ? topicId : state.topicId) ? ' active' : ''}`}
                  disabled={readOnly}
                  onClick={() => handleTopicChange(topic.id)}
                >
                  {topic.name}
                </button>
              ))}
            </div>
          </div>

          <div className="field-label">
            专注模式
            <div className="topic-picker">
              <button
                type="button"
                className={`topic-chip${mode === 'default' ? ' active' : ''}`}
                disabled={readOnly}
                onClick={() => setMode('default')}
              >
                默认 25 分钟
              </button>
              <button
                type="button"
                className={`topic-chip${mode === 'custom' ? ' active' : ''}`}
                disabled={readOnly}
                onClick={() => setMode('custom')}
              >
                自由模式
              </button>
              {mode === 'custom' && (
                <input
                  type="number"
                  min="1"
                  value={customMinutes}
                  disabled={readOnly}
                  onChange={(event) => setCustomMinutes(Number(event.target.value))}
                  aria-label="自定义时长（分钟）"
                />
              )}
            </div>
          </div>
        </div>
      </div>

      <div className="timer-goal">
        <div className="goal-line">
          <span className="goal-label">{readOnly ? '当日目标' : '今日目标'}（分钟）</span>
          {editingGoal && !readOnly ? (
            <input
              ref={goalInputRef}
              type="number"
              min="0"
              className="goal-input"
              value={goalDraft}
              onChange={(event) => setGoalDraft(event.target.value)}
              onBlur={handleGoalBlur}
              onKeyDown={(event) => {
                if (event.key === 'Enter') goalInputRef.current?.blur()
                if (event.key === 'Escape') {
                  setGoalDraft(String(goalQuery.data?.targetMinutes ?? 0))
                  setEditingGoal(false)
                }
              }}
              aria-label="今日目标（分钟）"
            />
          ) : (
            <>
              <span className="goal-value">{goalQuery.data?.targetMinutes ?? 0}</span>
              {!readOnly && (
                <button
                  type="button"
                  className="goal-edit"
                  aria-label="编辑今日目标"
                  onClick={startEditGoal}
                >
                  <Pencil size={14} strokeWidth={1.8} />
                </button>
              )}
            </>
          )}
        </div>
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${progress ?? 0}%` }}
          />
        </div>
        <div className="goal-caption">
          {goalQuery.data?.targetMinutes
            ? `${summaryQuery.data?.totalMinutes ?? 0} / ${goalQuery.data.targetMinutes} 分钟 · ${progress ?? 0}%`
            : goalQuery.isLoading
              ? '读取目标中…'
              : '这天未设目标'}
        </div>
      </div>
    </section>
  )
}
