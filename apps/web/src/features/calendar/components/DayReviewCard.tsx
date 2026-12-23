import { useState } from 'react'
import { Check, Eye } from 'lucide-react'
import {
  HEALTH_SLEEP_GOAL_DEFAULT,
  HEALTH_WAKE_TIME_DEFAULT,
  HEALTH_WATER_TARGET_DEFAULT,
  type HabitCheckIn,
  type HealthGoal,
  type MoodEntry,
  type MoodValue,
  type Schedule,
  type Task,
} from '@workbeach/shared'
import { PastelIcon, type PastelIconName } from '../../../components/PastelIcon'
import { formatTime } from '../../../lib/date'
import { evaluateTodayCards, formatSleepHours } from '../../health/logic'
import type { SleepSummary } from '../logic'
import '../calendar.css'

const MOOD_OPTIONS: Record<MoodValue, { icon: PastelIconName; label: string }> = {
  laugh: { icon: 'laugh', label: '开心' },
  meh: { icon: 'smile-plus', label: '平静' },
  frown: { icon: 'frown', label: '难过' },
  worried: { icon: 'worried', label: '焦虑' },
}

const FALLBACK_GOAL: HealthGoal = {
  id: 'fallback',
  sleepTime: HEALTH_SLEEP_GOAL_DEFAULT,
  wakeTime: HEALTH_WAKE_TIME_DEFAULT,
  waterTargetMl: HEALTH_WATER_TARGET_DEFAULT,
  createdAt: '',
  updatedAt: '',
  userId: '',
}

export interface DayReviewData {
  date: string
  mood: MoodEntry | null
  sleep: SleepSummary
  tasks: Task[]
  schedules: Schedule[]
  checkIns: HabitCheckIn[]
  healthGoal: HealthGoal | null
  focusMinutes: number
  holidayName?: string
  anniversaryTitles: string[]
}

function formatFocus(minutes: number): string {
  if (!minutes) return '0m'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${rest}m`
}

/** 两项都打卡算时长；只打一项列出已打卡时间 + 未记录；都没打显示未记录 */
function sleepText(sleep: SleepSummary): string {
  if (sleep.mode === 'none') return '未记录'
  if (sleep.mode === 'partial') {
    return sleep.parts.map((part) => `${part.label} ${part.time ?? '未记录'}`).join(' · ')
  }
  return formatSleepHours(sleep.hours ?? 0)
}

function ReviewMark({ done }: { done: boolean }) {
  return (
    <span className={`cal-review-mark${done ? ' is-done' : ''}`} aria-hidden="true">
      {done ? <Check size={11} strokeWidth={2.5} /> : null}
    </span>
  )
}

function scheduleTime(schedule: Schedule): string {
  if (schedule.allDay) return '全天'
  if (schedule.startTime) {
    return schedule.endTime
      ? `${schedule.startTime} - ${schedule.endTime}`
      : schedule.startTime
  }
  return '未设时间'
}

/** 健康打卡明细：早睡/早起取跨日配对时间，其余取当天实际打卡数据 */
function healthDetail(
  habitId: string,
  item: HabitCheckIn | undefined,
  sleep: SleepSummary,
  goal: HealthGoal | null,
): string {
  if (habitId === 'health-sleep' || habitId === 'health-wake') {
    const label = habitId === 'health-sleep' ? '早睡' : '早起'
    return sleep.parts.find((part) => part.label === label)?.time ?? '未记录'
  }
  if (habitId === 'health-water') {
    const ml = item?.waterMl
    if (ml === undefined) return '未记录'
    return goal && ml < goal.waterTargetMl
      ? `${ml}ml / 目标 ${goal.waterTargetMl}ml`
      : `${ml}ml`
  }
  if (habitId === 'health-skincare' || habitId === 'health-cooking') {
    return item?.selectedItems?.length ? item.selectedItems.join('、') : '未记录'
  }
  if (habitId === 'health-footbath') {
    return item?.done ? '已打卡' : '未记录'
  }
  if (habitId === 'health-weigh') {
    return item?.weightKg !== undefined ? `${item.weightKg}kg` : '未记录'
  }
  if (item?.checkedInAt) {
    return `打卡于 ${formatTime(new Date(item.checkedInAt))}`
  }
  return '未记录'
}

export function DayReviewCard({ data }: { data: DayReviewData }) {
  const [expanded, setExpanded] = useState(false)
  const mood = data.mood ? MOOD_OPTIONS[data.mood.mood] : null
  const doneTasks = data.tasks.filter((task) => task.status === 'done')
  const todoTasks = data.tasks.filter((task) => task.status !== 'done')
  const cards = evaluateTodayCards(
    data.checkIns,
    data.date,
    data.healthGoal ?? FALLBACK_GOAL,
  )
  const checkInsByHabit = new Map(data.checkIns.map((item) => [item.habitId, item]))
  const doneHealth = cards.filter((card) => card.done)
  const todoHealth = cards.filter((card) => !card.done)
  const specials = [data.holidayName, ...data.anniversaryTitles].filter(Boolean)

  return (
    <section className="cal-panel cal-review-panel">
      <header className="cal-card-head">
        <div className="cal-review-head-left">
          <h2 className="cal-panel-title">当日回顾</h2>
          <span className="cal-review-date">{data.date}</span>
        </div>
        <button
          type="button"
          className="cal-review-toggle"
          aria-expanded={expanded}
          onClick={() => setExpanded((value) => !value)}
        >
          <Eye size={14} strokeWidth={1.8} />
          {expanded ? '收起明细' : '展开明细'}
        </button>
      </header>

      <div className="cal-review-lead">
        <div className="cal-review-mood">
          <span className="cal-review-label">今日心情：</span>
          {mood ? (
            <span className="cal-mood-value">
              <PastelIcon name={mood.icon} size={22} />
              {mood.label}
            </span>
          ) : (
            <span className="cal-review-muted">未记录</span>
          )}
        </div>
        <p className="cal-review-line">
          <span className="cal-review-label">睡眠时长：</span>
          <span className="cal-review-muted">{sleepText(data.sleep)}</span>
        </p>
      </div>

      <div className="cal-review-divider" />

      {expanded ? (
        <div className="cal-review-sections">
          <section className="cal-review-section">
            <h3 className="cal-review-section-title">
              学习 / 工作任务 <span>{doneTasks.length} / {data.tasks.length} 完成</span>
            </h3>
            {doneTasks.length > 0 && (
              <>
                <p className="cal-review-group-label">已完成</p>
                <ul className="cal-review-items">
                  {doneTasks.map((task) => (
                    <li key={task.id} className="cal-review-item">
                      <ReviewMark done />
                      <span className="cal-review-item-title">{task.title}</span>
                      <span className="cal-review-chip">
                        {task.category === 'study' ? '学习' : '工作'}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {todoTasks.length > 0 && (
              <>
                <p className="cal-review-group-label">未完成</p>
                <ul className="cal-review-items">
                  {todoTasks.map((task) => (
                    <li key={task.id} className="cal-review-item">
                      <ReviewMark done={false} />
                      <span className="cal-review-item-title">{task.title}</span>
                      <span className="cal-review-chip">
                        {task.category === 'study' ? '学习' : '工作'}
                      </span>
                    </li>
                  ))}
                </ul>
              </>
            )}
            {data.tasks.length === 0 && <p className="cal-review-empty">当日无任务</p>}
          </section>

          <section className="cal-review-section">
            <h3 className="cal-review-section-title">
              当日安排 <span>{data.schedules.length} 条</span>
            </h3>
            {data.schedules.length > 0 ? (
              <ul className="cal-review-items">
                {data.schedules.map((schedule) => (
                  <li key={schedule.id} className="cal-review-item">
                    <ReviewMark done={schedule.done} />
                    <span className="cal-review-item-title">{schedule.title}</span>
                    <span className="cal-review-item-detail">{scheduleTime(schedule)}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cal-review-empty">当日无安排</p>
            )}
          </section>

          <section className="cal-review-section">
            <h3 className="cal-review-section-title">
              健康打卡 <span>{doneHealth.length} / {cards.length}</span>
            </h3>
            <p className="cal-review-group-label">已完成</p>
            {doneHealth.length > 0 ? (
              <ul className="cal-review-items">
                {doneHealth.map((card) => (
                  <li key={card.id} className="cal-review-item">
                    <ReviewMark done />
                    <span className="cal-review-item-title">{card.name}</span>
                    <span className="cal-review-item-detail">
                      {healthDetail(card.id, checkInsByHabit.get(card.id), data.sleep, data.healthGoal)}
                    </span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="cal-review-empty">暂无已完成打卡</p>
            )}
            <p className="cal-review-group-label">未完成</p>
            {todoHealth.length > 0 ? (
              <ul className="cal-review-items">
                {todoHealth.map((card) => {
                  const detail = healthDetail(
                    card.id,
                    checkInsByHabit.get(card.id),
                    data.sleep,
                    data.healthGoal,
                  )
                  const reason = checkInsByHabit.get(card.id)?.reason
                  return (
                    <li key={card.id} className="cal-review-item">
                      <ReviewMark done={false} />
                      <span className="cal-review-item-title">{card.name}</span>
                      <span className="cal-review-item-detail">
                        {detail}{reason ? ` · ${reason}` : ''}
                      </span>
                    </li>
                  )
                })}
              </ul>
            ) : (
              <p className="cal-review-empty">全部完成</p>
            )}
          </section>
        </div>
      ) : (
        <ul className="cal-review-list">
          <li>学习 / 工作任务：<span className="cal-review-value">{doneTasks.length} / {data.tasks.length} 完成</span></li>
          <li>当日安排：<span className="cal-review-value">{data.schedules.length} 条</span></li>
          <li>健康打卡：<span className="cal-review-value">{doneHealth.length} / {cards.length}</span></li>
          <li>专注时长：<span className="cal-review-value">{formatFocus(data.focusMinutes)}</span></li>
          {specials.length > 0 && (
            <li>特殊日子：<span className="cal-review-value">{specials.join(' · ')}</span></li>
          )}
        </ul>
      )}

      {expanded && (
        <div className="cal-review-foot">
          <p>专注时长：<span className="cal-review-value">{formatFocus(data.focusMinutes)}</span></p>
          {specials.length > 0 && (
            <p>特殊日子：<span className="cal-review-value">{specials.join(' · ')}</span></p>
          )}
        </div>
      )}

    </section>
  )
}
