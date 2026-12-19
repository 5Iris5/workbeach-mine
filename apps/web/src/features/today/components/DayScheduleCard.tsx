import { useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, Check, Trash2, X } from 'lucide-react'
import {
  useCreateSchedule,
  useDeleteSchedule,
  useSchedules,
} from '../../schedules/hooks/useSchedules'

interface DayScheduleCardProps {
  today: string
}

export function DayScheduleCard({ today }: DayScheduleCardProps) {
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)

  // 今日安排与生活页时间轴共用同一套 Schedule，不再按健康/生活分类过滤
  const schedulesQuery = useSchedules({ date: today })
  const createSchedule = useCreateSchedule()
  const deleteSchedule = useDeleteSchedule()
  const schedules = schedulesQuery.data ?? []

  async function handleAdd() {
    const title = draft.trim()
    if (!title) return
    await createSchedule.mutateAsync({ title, date: today })
    setDraft('')
    setAdding(false)
  }

  async function handleDelete(id: string) {
    await deleteSchedule.mutateAsync(id)
    setConfirmId(null)
  }

  return (
    <section className="panel day-panel">
      <div className="day-heading">
        <h2 className="panel-title">今日安排</h2>
        <div className="day-actions">
          <Link className="day-life-link" to="/life" aria-label="打开生活页">
            <ArrowUpRight size={15} strokeWidth={1.9} />
          </Link>
        </div>
      </div>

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
              <span className="schedule-title">{item.title}</span>
              {item.done && <span className="schedule-done">已完成</span>}
              <span className="schedule-time">
                {item.allDay ? '全天' : item.startTime ?? ''}
              </span>
              {confirmId === item.id ? (
                <span className="schedule-confirm">
                  <span className="schedule-confirm-text">删除？</span>
                  <button
                    type="button"
                    className="schedule-icon-btn danger"
                    aria-label="确认删除"
                    onClick={() => void handleDelete(item.id)}
                  >
                    <Check size={13} strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    className="schedule-icon-btn"
                    aria-label="取消删除"
                    onClick={() => setConfirmId(null)}
                  >
                    <X size={13} strokeWidth={2.2} />
                  </button>
                </span>
              ) : (
                <button
                  type="button"
                  className="schedule-icon-btn"
                  aria-label={`删除${item.title}`}
                  onClick={() => setConfirmId(item.id)}
                >
                  <Trash2 size={13} strokeWidth={1.8} />
                </button>
              )}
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
