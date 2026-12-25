import { useState } from 'react'
import { Check, Lock, Pencil, X } from 'lucide-react'
import {
  HEALTH_SLEEP_GOAL_DEFAULT,
  HEALTH_WAKE_TIME_DEFAULT,
  HEALTH_WATER_TARGET_DEFAULT,
  type HabitCheckIn,
  type HealthGoal,
} from '@workbeach/shared'
import { weekStartKey } from '../../../lib/date'
import type { HealthGoalPayload } from '../api'
import {
  autoWeight,
  computeSleepHours,
  exerciseWeightDelta,
  formatSleepHours,
} from '../logic'

type EditableKey =
  | 'sleepTime'
  | 'wakeTime'
  | 'waterTargetMl'
  | 'startWeightKg'
  | 'targetWeightKg'

interface HealthGoalsCardProps {
  goal: HealthGoal | null
  checkIns: HabitCheckIn[]
  today: string
  onUpdate: (payload: HealthGoalPayload) => Promise<void>
}

interface GoalRow {
  key: EditableKey | 'sleepHours' | 'exerciseWeightKg'
  label: string
  hint: string
  value: string
  auto?: boolean
  locked?: boolean
  readOnly?: boolean
}

export function HealthGoalsCard({
  goal,
  checkIns,
  today,
  onUpdate,
}: HealthGoalsCardProps) {
  const [editingKey, setEditingKey] = useState<EditableKey | null>(null)
  const [draft, setDraft] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const sleepLocked = Boolean(
    goal?.sleepTimeUpdatedWeek && goal.sleepTimeUpdatedWeek === weekStartKey(),
  )
  const autoStart = autoWeight(checkIns, 'earliest')
  const startWeight = goal?.startWeightKg ?? autoStart
  const exerciseWeight = exerciseWeightDelta(checkIns, today)

  const rows: GoalRow[] = [
    {
      key: 'sleepTime',
      label: '早睡目标',
      hint: '时间一周只允许修改一次',
      value: goal?.sleepTime ?? HEALTH_SLEEP_GOAL_DEFAULT,
      locked: sleepLocked,
    },
    {
      key: 'wakeTime',
      label: '起床时间',
      hint: '起床时间默认09:00，可修改',
      value: goal?.wakeTime ?? HEALTH_WAKE_TIME_DEFAULT,
    },
    {
      key: 'sleepHours',
      label: '睡觉时长',
      hint: '早睡打卡时间与早起打卡时间差',
      value: formatSleepHours(computeSleepHours(checkIns)),
      readOnly: true,
    },
    {
      key: 'waterTargetMl',
      label: '每日喝水目标',
      hint: '用于计算喝水是否达标',
      value: `${goal?.waterTargetMl ?? HEALTH_WATER_TARGET_DEFAULT}ml`,
    },
    {
      key: 'startWeightKg',
      label: '起始体重',
      hint: '体重起点，留空自动取最早晨重',
      value: startWeight !== undefined ? `${startWeight}kg` : 'kg',
      auto: goal?.startWeightKg == null && autoStart !== undefined,
    },
    {
      key: 'targetWeightKg',
      label: '目标体重',
      hint: '目标体重以填入为准',
      value: goal?.targetWeightKg != null ? `${goal.targetWeightKg}kg` : 'kg',
    },
    {
      key: 'exerciseWeightKg',
      label: '运动后体重差',
      hint: '称重 − 运动后体重，缺一项则为 0',
      value: `${exerciseWeight}kg`,
      auto: true,
      readOnly: true,
    },
  ]

  function beginEdit(row: GoalRow) {
    if (
      row.readOnly ||
      row.key === 'sleepHours' ||
      row.key === 'exerciseWeightKg'
    ) {
      return
    }
    setError(null)
    if (row.locked) {
      setError('本周已修改过，下周一可再修改')
      return
    }
    const raw =
      row.key === 'waterTargetMl'
        ? String(goal?.waterTargetMl ?? HEALTH_WATER_TARGET_DEFAULT)
        : row.key === 'sleepTime'
          ? row.value
          : row.key === 'wakeTime'
            ? row.value
            : row.auto
              ? ''
              : goal?.[row.key] != null
                ? String(goal[row.key])
                : ''
    setDraft(raw)
    setEditingKey(row.key)
  }

  function inputType(key: EditableKey) {
    if (key === 'sleepTime' || key === 'wakeTime') return 'time'
    if (key === 'waterTargetMl') return 'number'
    return 'number'
  }

  async function saveEdit() {
    if (!editingKey) return
    const key = editingKey
    const text = draft.trim()
    let value: string | number | null
    if (key === 'sleepTime' || key === 'wakeTime') {
      if (!/^\d{2}:\d{2}$/.test(text)) {
        setError('请输入有效时间')
        return
      }
      value = text
    } else if (key === 'waterTargetMl') {
      const parsed = Number(text)
      if (!Number.isFinite(parsed) || parsed <= 0) {
        setError('请输入大于 0 的毫升数')
        return
      }
      value = Math.round(parsed)
    } else {
      if (text === '') {
        value = null
      } else {
        const parsed = Number(text)
        if (!Number.isFinite(parsed) || parsed <= 0) {
          setError('请输入大于 0 的体重')
          return
        }
        value = parsed
      }
    }

    setSaving(true)
    setError(null)
    try {
      await onUpdate({ [key]: value })
      setEditingKey(null)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  return (
    <aside className="health-card health-goals">
      <header className="health-card-head">
        <h2 className="health-card-title">健康目标</h2>
      </header>
      <div className="goals-list">
        {rows.map((row) => (
          <div className="goal-row" key={row.key}>
            <div className="goal-row-top">
              <span className="goal-label">{row.label}</span>
              {editingKey === row.key ? (
                <div className="goal-edit">
                  <input
                    autoFocus
                    type={inputType(row.key as EditableKey)}
                    step={row.key === 'waterTargetMl' ? '1' : '0.1'}
                    min="0"
                    value={draft}
                    onChange={(event) => setDraft(event.target.value)}
                    onKeyDown={(event) => {
                      if (event.key === 'Enter') void saveEdit()
                      if (event.key === 'Escape') {
                        setEditingKey(null)
                        setError(null)
                      }
                    }}
                  />
                  <button
                    type="button"
                    className="goal-edit-btn"
                    aria-label="保存"
                    disabled={saving}
                    onClick={() => void saveEdit()}
                  >
                    <Check size={13} strokeWidth={2.4} />
                  </button>
                  <button
                    type="button"
                    className="goal-edit-btn"
                    aria-label="取消"
                    onClick={() => {
                      setEditingKey(null)
                      setError(null)
                    }}
                  >
                    <X size={13} strokeWidth={2.2} />
                  </button>
                </div>
              ) : (
                <button
                  type="button"
                  className={`goal-value${row.readOnly ? ' readonly' : ''}`}
                  disabled={row.readOnly}
                  title={
                    row.readOnly
                      ? row.key === 'sleepHours'
                        ? '由早睡/早起打卡时间自动计算'
                        : '由当天称重与运动后体重自动计算'
                      : row.locked
                        ? '本周已修改过，下周一可再修改'
                        : '点击修改'
                  }
                  onClick={() => beginEdit(row)}
                >
                  {row.auto && <span className="goal-auto">自动</span>}
                  <span>{row.value}</span>
                  {row.locked ? (
                    <Lock size={12} strokeWidth={1.8} aria-hidden="true" />
                  ) : row.readOnly ? null : (
                    <Pencil size={11} strokeWidth={1.8} aria-hidden="true" />
                  )}
                </button>
              )}
            </div>
            <p className="goal-hint">{row.hint}</p>
          </div>
        ))}
      </div>
      {error && <p className="goal-error">{error}</p>}
    </aside>
  )
}
