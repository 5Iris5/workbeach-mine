import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, X } from 'lucide-react'
import type { MoodValue } from '@workbeach/shared'
import { PastelIcon, type PastelIconName } from '../../../components/PastelIcon'
import { useDailySummary } from '../hooks'
import { formatMinutes } from '../logic'

/** 与 Today 右栏心情四态完全一致的图标映射 */
const MOOD_ICONS: Record<MoodValue, { icon: PastelIconName; label: string }> = {
  laugh: { icon: 'laugh', label: '开心' },
  meh: { icon: 'smile-plus', label: '平静' },
  frown: { icon: 'frown', label: '难过' },
  worried: { icon: 'worried', label: '焦虑' },
}

interface DayDetailDrawerProps {
  date: string | null
  onClose: () => void
}

export function DayDetailDrawer({ date, onClose }: DayDetailDrawerProps) {
  const summary = useDailySummary(date)

  useEffect(() => {
    if (!date) return
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') onClose()
    }
    document.addEventListener('keydown', onKeyDown)
    return () => document.removeEventListener('keydown', onKeyDown)
  }, [date, onClose])

  if (!date) return null
  const data = summary.data
  const mood = data?.mood ? MOOD_ICONS[data.mood] : null

  return (
    <div className="review-modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="review-modal"
        onClick={(event) => event.stopPropagation()}
        role="dialog"
        aria-modal="true"
        aria-label={`${date} 当日小结`}
      >
        <div className="review-modal-head">
          <div>
            <div className="review-modal-eyebrow">当日小结</div>
            <h3>{date}</h3>
          </div>
          <button type="button" className="review-icon-btn" onClick={onClose} aria-label="关闭">
            <X size={16} strokeWidth={1.8} />
          </button>
        </div>
        {summary.isLoading && <p className="review-muted">加载中…</p>}
        {summary.isError && <p className="review-muted">加载失败，请稍后重试</p>}
        {data && (
          <>
            <dl className="review-modal-list">
              <div>
                <dt>心情</dt>
                <dd className={mood ? 'review-modal-mood' : undefined}>
                  {mood ? <PastelIcon name={mood.icon} size={30} title={mood.label} /> : '未记录'}
                </dd>
              </div>
              <div><dt>睡眠</dt><dd>{data.sleep.text}</dd></div>
              <div><dt>学习 / 工作任务</dt><dd>{data.tasksDone} / {data.tasksTotal} 完成</dd></div>
              <div><dt>当日安排</dt><dd>{data.scheduleCount} 条</dd></div>
              <div><dt>健康打卡</dt><dd>{data.healthDone} / {data.healthTotal}</dd></div>
              <div><dt>专注时长</dt><dd>{formatMinutes(data.focusMinutes)}</dd></div>
              <div><dt>新增灵感</dt><dd>{data.noteCount} 条</dd></div>
              {data.holidayName && <div><dt>节假日</dt><dd>{data.holidayName}</dd></div>}
              {data.anniversaryTitles.length > 0 && (
                <div><dt>纪念日</dt><dd>{data.anniversaryTitles.join(' · ')}</dd></div>
              )}
            </dl>
            <Link className="review-modal-link" to={`/calendar?date=${date}`}>
              在日历查看当日回顾 <ArrowUpRight size={14} strokeWidth={1.8} />
            </Link>
          </>
        )}
      </div>
    </div>
  )
}
