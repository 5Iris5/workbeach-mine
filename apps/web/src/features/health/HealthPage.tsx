import { useEffect, useMemo, useRef, useState } from 'react'
import {
  COOKING_OPTIONS,
  HEALTH_SLEEP_GOAL_DEFAULT,
  HEALTH_WAKE_TIME_DEFAULT,
  SKINCARE_OPTIONS,
} from '@workbeach/shared'
import { formatDate, getWeekDays } from '../../lib/date'
import type { HealthCheckInPayload, HealthGoalPayload } from './api'
import {
  useHealthCheckIns,
  useHealthGoal,
  useHealthHabits,
  useSaveHealthCheckIn,
  useUpdateHealthGoal,
} from './hooks'
import { buildMatrixExportData, exportMatrixPng } from './exportMatrix'
import {
  buildHabitRanking,
  buildWeeklyMissed,
  daysInYear,
  evaluateTodayCards,
  findCheckIn,
  isCheckInBeforeTarget,
  monthDayKeys,
  type HealthCardState,
} from './logic'
import { HealthGoalsCard } from './components/HealthGoalsCard'
import {
  HealthModal,
  type ExerciseSubmitPayload,
  type HealthModalState,
} from './components/HealthModal'
import { MonthMatrixCard } from './components/MonthMatrixCard'
import {
  WeeklyRankingCard,
  type RankingPeriod,
} from './components/WeeklyRankingCard'
import { TodayCheckInCard } from './components/TodayCheckInCard'
import { WeeklyMissedCard } from './components/WeeklyMissedCard'
import './health.css'

export function HealthPage() {
  const today = formatDate(new Date())
  const weekDays = useMemo(() => getWeekDays(), [])
  const [month, setMonth] = useState(() => {
    const now = new Date()
    return { year: now.getFullYear(), month: now.getMonth() + 1 }
  })
  const [rankingPeriod, setRankingPeriod] = useState<RankingPeriod>('week')
  const dayKeys = useMemo(
    () => monthDayKeys(month.year, month.month),
    [month.year, month.month],
  )
  const rankingRange = useMemo(() => {
    switch (rankingPeriod) {
      case 'week':
        return {
          from: weekDays[0].key,
          to: weekDays[6].key,
          totalDays: 7,
        }
      case 'month':
        return {
          from: dayKeys[0],
          to: dayKeys[dayKeys.length - 1],
          totalDays: dayKeys.length,
        }
      case 'year':
        return {
          from: `${month.year}-01-01`,
          to: `${month.year}-12-31`,
          totalDays: daysInYear(month.year),
        }
    }
  }, [rankingPeriod, weekDays, dayKeys, month.year])
  const from = [
    weekDays[0].key,
    dayKeys[0],
    ...(rankingPeriod === 'year' ? [rankingRange.from] : []),
  ].sort()[0]
  const to = [
    weekDays[6].key,
    dayKeys[dayKeys.length - 1],
    today,
    ...(rankingPeriod === 'year' ? [rankingRange.to] : []),
  ].sort().at(-1)!

  useHealthHabits()
  const checkInsQuery = useHealthCheckIns(from, to)
  const goalQuery = useHealthGoal()
  const saveCheckIn = useSaveHealthCheckIn()
  const updateGoal = useUpdateHealthGoal()

  const checkIns = checkInsQuery.data ?? []
  const goal = goalQuery.data ?? null
  const [modal, setModal] = useState<HealthModalState>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const noticeTimer = useRef<number | undefined>(undefined)

  useEffect(
    () => () => {
      if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    },
    [],
  )

  function showNotice(message: string) {
    setNotice(message)
    if (noticeTimer.current) window.clearTimeout(noticeTimer.current)
    noticeTimer.current = window.setTimeout(() => setNotice(null), 2600)
  }

  async function persist(payload: HealthCheckInPayload) {
    try {
      await saveCheckIn.mutateAsync(payload)
    } catch {
      showNotice('保存失败，请重试')
    }
  }

  const cards = goal
    ? evaluateTodayCards(
        checkIns.filter((item) => item.date === today),
        today,
        goal,
      )
    : []
  const doneCount = cards.filter((card) => card.done).length
  const ranking = buildHabitRanking(
    checkIns,
    rankingRange.from,
    rankingRange.to,
    rankingRange.totalDays,
  )
  const missedRows = buildWeeklyMissed(checkIns, weekDays, today)

  function shiftMonth(delta: number) {
    setMonth((current) => {
      const next = new Date(current.year, current.month - 1 + delta, 1)
      return { year: next.getFullYear(), month: next.getMonth() + 1 }
    })
  }

  function handleCardClick(card: HealthCardState) {
    const current = findCheckIn(checkIns, card.id, today)
    switch (card.key) {
      case 'sleep':
      case 'wake': {
        const target =
          card.key === 'sleep'
            ? goal?.sleepTime ?? HEALTH_SLEEP_GOAL_DEFAULT
            : goal?.wakeTime ?? HEALTH_WAKE_TIME_DEFAULT
        const checkedInAt = new Date().toISOString()
        void persist({
          habitId: card.id,
          date: today,
          done: isCheckInBeforeTarget(checkedInAt, target),
          checkedInAt,
        })
        break
      }
      case 'footbath':
        void persist({
          habitId: card.id,
          date: today,
          done: !current?.done,
        })
        break
      case 'water':
        setModal({
          type: 'number',
          habitId: card.id,
          kind: 'water',
          title: '喝水量',
          unit: 'ml',
          initial: current?.waterMl,
          step: 1,
        })
        break
      case 'weigh':
        setModal({
          type: 'number',
          habitId: card.id,
          kind: 'weigh',
          title: '体重',
          unit: 'kg',
          initial: current?.weightKg,
          step: 0.1,
        })
        break
      case 'skincare':
        setModal({
          type: 'options',
          habitId: card.id,
          title: '护肤',
          options: SKINCARE_OPTIONS,
          initial: current?.selectedItems ?? [],
        })
        break
      case 'cooking':
        setModal({
          type: 'options',
          habitId: card.id,
          title: '做饭',
          options: COOKING_OPTIONS,
          initial: current?.selectedItems ?? [],
        })
        break
      case 'exercise':
        setModal({
          type: 'exercise',
          habitId: card.id,
          title: card.name,
          initialTypes: current?.exerciseTypes,
          initialMinutes: current?.exerciseMinutes,
          initialWeight: current?.afterExerciseWeightKg,
        })
        break
    }
  }

  function handleOptionsSubmit(items: string[]) {
    if (modal?.type !== 'options') return
    void persist({
      habitId: modal.habitId,
      date: today,
      done: items.length > 0,
      selectedItems: items,
    })
    setModal(null)
  }

  function handleNumberSubmit(value: number | null) {
    if (modal?.type !== 'number') return
    if (modal.kind === 'water') {
      void persist({
        habitId: modal.habitId,
        date: today,
        done: value !== null && value >= (goal?.waterTargetMl ?? 1200),
        waterMl: value,
      })
    } else {
      void persist({
        habitId: modal.habitId,
        date: today,
        done: value !== null,
        weightKg: value,
      })
    }
    setModal(null)
  }

  function handleExerciseSubmit(payload: ExerciseSubmitPayload) {
    if (modal?.type !== 'exercise') return
    void persist({
      habitId: modal.habitId,
      date: today,
      done: true,
      exerciseTypes: payload.exerciseTypes,
      exerciseMinutes: payload.exerciseMinutes,
      afterExerciseWeightKg: payload.afterExerciseWeightKg,
    })
    setModal(null)
  }

  function handleReasonSubmit(reason: string) {
    if (modal?.type !== 'reason') return
    const existing = findCheckIn(checkIns, modal.habitId, modal.date)
    void persist({
      habitId: modal.habitId,
      date: modal.date,
      done: existing?.done ?? false,
      reason: reason || null,
    })
    setModal(null)
  }

  async function handleGoalUpdate(payload: HealthGoalPayload) {
    await updateGoal.mutateAsync(payload)
  }

  async function handleExportMatrix() {
    try {
      await exportMatrixPng(
        buildMatrixExportData(
          month.year,
          month.month,
          dayKeys,
          checkIns,
          today,
        ),
      )
    } catch {
      showNotice('导出失败，请重试')
    }
  }

  return (
    <div className="health-page">
      <header className="health-header">
        <p className="health-eyebrow">03 / LIFE · 健康</p>
        <h1 className="health-title">健康</h1>
        <p className="health-subtitle">
          每日 8 项习惯打卡 · 体重与运动记录 · 本周排行、未完成原因与月度进度
        </p>
      </header>

      <div className="health-grid">
        <HealthGoalsCard
          goal={goal}
          checkIns={checkIns}
          today={today}
          onUpdate={handleGoalUpdate}
        />
        <div className="health-main">
          {goal ? (
            <TodayCheckInCard
              cards={cards}
              doneCount={doneCount}
              onCardClick={handleCardClick}
            />
          ) : (
            <section className="health-card health-loading">加载健康数据…</section>
          )}
          <div className="health-mid">
            <WeeklyRankingCard
              rows={ranking}
              period={rankingPeriod}
              onPeriodChange={setRankingPeriod}
            />
            <WeeklyMissedCard
              rows={missedRows}
              weekDays={weekDays}
              onOpenReason={(payload) => setModal({ type: 'reason', ...payload })}
            />
          </div>
        </div>

        

        <MonthMatrixCard
          year={month.year}
          month={month.month}
          dayKeys={dayKeys}
          checkIns={checkIns}
          today={today}
          onShiftMonth={shiftMonth}
          onExport={() => void handleExportMatrix()}
        />
      </div>

      <HealthModal
        state={modal}
        onClose={() => setModal(null)}
        onOptionsSubmit={handleOptionsSubmit}
        onNumberSubmit={handleNumberSubmit}
        onExerciseSubmit={handleExerciseSubmit}
        onReasonSubmit={handleReasonSubmit}
      />

      {notice && (
        <div className="health-notice" role="status">
          {notice}
        </div>
      )}
    </div>
  )
}
