import { Link } from 'react-router-dom'
import type { MoodEntry, MoodValue } from '@workbeach/shared'
import { ArrowUpRight } from 'lucide-react'
import { PastelIcon, type PastelIconName } from '../../../components/PastelIcon'
import { formatSleepHours } from '../../health/logic'
import type { SleepSummary } from '../logic'
import '../calendar.css'

const MOOD_OPTIONS: Record<MoodValue, { icon: PastelIconName; label: string }> = {
  laugh: { icon: 'laugh', label: '开心' },
  meh: { icon: 'meh', label: '平静' },
  frown: { icon: 'frown', label: '难过' },
  worried: { icon: 'worried', label: '焦虑' },
}

export interface DayReviewData {
  date: string
  mood: MoodEntry | null
  sleep: SleepSummary
  tasksDone: number
  tasksTotal: number
  scheduleCount: number
  healthDone: number
  healthTotal: number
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

export function DayReviewCard({ data }: { data: DayReviewData }) {
  const mood = data.mood ? MOOD_OPTIONS[data.mood.mood] : null

  return (
    <section className="cal-panel cal-review-panel">
      <header className="cal-card-head">
        <h2 className="cal-panel-title">当日回顾</h2>
        <span className="cal-review-date">{data.date}</span>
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
        <p className="cal-review-line">睡眠时长：{sleepText(data.sleep)}</p>
      </div>

      <div className="cal-review-divider" />

      <ul className="cal-review-list">
        <li>学习 / 工作任务：{data.tasksDone} / {data.tasksTotal} 完成</li>
        <li>当日安排：{data.scheduleCount} 条</li>
        <li>健康打卡：{data.healthDone} / {data.healthTotal}</li>
        <li>专注时长：{formatFocus(data.focusMinutes)}</li>
        {(data.holidayName || data.anniversaryTitles.length > 0) && (
          <li>
            特殊日子：
            {[data.holidayName, ...data.anniversaryTitles].filter(Boolean).join(' · ')}
          </li>
        )}
      </ul>

      <div className="cal-review-links">
        <Link to="/today">今日 <ArrowUpRight size={12} /></Link>
        <Link to="/learning">学习 <ArrowUpRight size={12} /></Link>
        <Link to="/health">健康 <ArrowUpRight size={12} /></Link>
      </div>
    </section>
  )
}
