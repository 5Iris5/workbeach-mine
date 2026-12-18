import { useState } from 'react'
import { ChevronLeft, ChevronRight } from 'lucide-react'
import type { FocusSession } from '@workbeach/shared'
import { periodRange, shiftDate } from '../../../lib/date'
import { useFocusSessions } from '../hooks/useFocusSessions'

type Filter = 'today' | 'week' | 'month' | 'all'

interface FocusRecordListProps {
  date: string
  initialFilter?: Filter
}

const FILTERS: { value: Filter; label: string }[] = [
  { value: 'today', label: '今天' },
  { value: 'week', label: '本周' },
  { value: 'month', label: '本月' },
  { value: 'all', label: '全部' },
]

const PAGE_SIZE = 10

function groupByDate(items: FocusSession[]): Map<string, FocusSession[]> {
  const groups = new Map<string, FocusSession[]>()
  for (const item of items) {
    const list = groups.get(item.date) ?? []
    list.push(item)
    groups.set(item.date, list)
  }
  return groups
}

function dayLabel(date: string, today: string): string {
  if (date === today) return '今天'
  if (date === shiftDate(today, -1)) return '昨天'
  return date
}

export function FocusRecordList({ date, initialFilter = 'all' }: FocusRecordListProps) {
  const [filter, setFilter] = useState<Filter>(initialFilter)
  const [page, setPage] = useState(1)

  const range = filter === 'all' ? {} : periodRange(date, filter === 'today' ? 'day' : filter)
  const query = useFocusSessions({ ...range, page, pageSize: PAGE_SIZE })
  const result = query.data
  const items = result?.items ?? []
  const total = result?.total ?? 0
  const totalPages = Math.max(1, Math.ceil(total / PAGE_SIZE))
  const groups = groupByDate(items)

  function changeFilter(next: Filter) {
    setFilter(next)
    setPage(1)
  }

  return (
    <section className="panel record-card">
      <header className="panel-head">
        <h2 className="panel-title">专注记录</h2>
        <span className="record-total">共 {total} 条</span>
      </header>

      <div className="record-filters">
        {FILTERS.map((item) => (
          <button
            key={item.value}
            type="button"
            className={`tab${filter === item.value ? ' active' : ''}`}
            onClick={() => changeFilter(item.value)}
          >
            {item.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="empty-state"><span>这个范围内还没有专注记录。</span></div>
      ) : (
        <div className="record-groups">
          {[...groups.entries()].map(([day, sessions]) => (
            <div key={day} className="record-group">
              <div className="record-day">{dayLabel(day, date)} · {sessions.length} 条</div>
              <ul className="record-list">
                {sessions.map((session) => (
                  <li
                    key={session.id}
                    className={`record-item${session.status === 'abandoned' ? ' abandoned' : ''}`}
                  >
                    <span className="record-time">
                      {new Date(session.startedAt).toLocaleTimeString('zh-CN', {
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    <span className="record-topic">{session.topicName}</span>
                    <span className="record-minutes">
                      {session.status === 'completed'
                        ? `${session.minutes} 分钟`
                        : `放弃 · 经过 ${session.elapsedMinutes} 分钟`}
                    </span>
                    <span className="record-status">
                      {session.status === 'completed' ? '完成' : '未计入'}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <div className="record-pager">
          <button type="button" disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>
            <ChevronLeft size={14} /> 上一页
          </button>
          <span>{page} / {totalPages}</span>
          <button
            type="button"
            disabled={page >= totalPages}
            onClick={() => setPage((value) => value + 1)}
          >
            下一页 <ChevronRight size={14} />
          </button>
        </div>
      )}
    </section>
  )
}
