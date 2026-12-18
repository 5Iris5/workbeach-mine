import { useState } from 'react'
import { ArrowUpRight, PanelsTopLeft } from 'lucide-react'
import type { ScheduleCategory } from '@workbeach/shared'
import { formatTime } from '../../../lib/date'
import {
  useCreateSchedule,
  useSchedules,
} from '../../schedules/hooks/useSchedules'

interface DayScheduleCardProps {
  today: string
}

type DayCategory = Extract<ScheduleCategory, 'health' | 'life'>

export function DayScheduleCard({ today }: DayScheduleCardProps) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [addCategory, setAddCategory] = useState<DayCategory>('health')
  const [showProgress, setShowProgress] = useState(false)
  const [now, setNow] = useState(formatTime())

  const schedulesQuery = useSchedules({
    date: today,
    categories: ['health', 'life'],
  })
  const createSchedule = useCreateSchedule()
  const schedules = schedulesQuery.data ?? []
  const doneCount = schedules.filter((item) => item.done).length

  async function handleAdd() {
    const title = draft.trim()
    if (!title) return
    await createSchedule.mutateAsync({
      title,
      date: today,
      category: addCategory,
    })
    setDraft('')
    setAdding(false)
  }

  return (
    <section className="panel day-panel">
      <div className="day-meta">
        <span>YOUR DAY · {now}</span>
        <div className="day-actions">
          <button
            type="button"
            className="text-btn"
            onClick={() => {
              setShowProgress((value) => !value)
              setNow(formatTime())
            }}
          >
            <PanelsTopLeft size={12} /> {showProgress ? '隐藏进度' : '显示进度'}
          </button>
          <a className="text-btn" href="/calendar">
            打开日历 <ArrowUpRight size={12} />
          </a>
        </div>
      </div>
      <h2 className="panel-title">今日安排</h2>

      {showProgress && schedules.length > 0 && (
        <div className="progress-track">
          <div
            className="progress-fill"
            style={{ width: `${(doneCount / schedules.length) * 100}%` }}
          />
        </div>
      )}

      {schedules.length === 0 && !adding ? (
        <div className="empty-line">
          <span>今天还没有安排，给自己留一点呼吸的空间。</span>
          <button type="button" className="text-action" onClick={() => setAdding(true)}>
            + 添加日程
          </button>
        </div>
      ) : (
        <div className="schedule-list">
          {schedules.map((item) => (
            <div className="schedule-item" key={item.id}>
              <span className="schedule-time">
                {item.allDay ? '全天' : item.startTime ?? ''}
              </span>
              <span className="schedule-title">{item.title}</span>
              {item.done && <span className="schedule-done">已完成</span>}
            </div>
          ))}
          {!adding && (
            <button type="button" className="text-action" onClick={() => setAdding(true)}>
              + 添加日程
            </button>
          )}
        </div>
      )}

      {adding && (
        <div className="inline-form">
          <select
            className="inline-select"
            aria-label="安排分类"
            value={addCategory}
            onChange={(event) =>
              setAddCategory(event.target.value as DayCategory)
            }
          >
            <option value="health">健康</option>
            <option value="life">生活</option>
          </select>
          <input
            className="inline-input"
            value={draft}
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleAdd()
            }}
            placeholder="今天想安排什么？"
            autoFocus
          />
          <button type="button" className="primary-btn" onClick={() => void handleAdd()}>
            保存
          </button>
          <button type="button" className="text-btn" onClick={() => setAdding(false)}>
            取消
          </button>
        </div>
      )}
    </section>
  )
}
