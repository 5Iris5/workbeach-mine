import { useState } from 'react'
import { ArrowUpRight, Clock } from 'lucide-react'
import { useFocusSessions } from '../../focus/hooks/useFocusSessions'

/** 卡片内只按当前选中日期展示专注项，状态可切换 */
type StatusTab = 'completed' | 'pending'

const STATUS_TABS: { value: StatusTab; label: string }[] = [
  { value: 'completed', label: '已完成' },
  { value: 'pending', label: '未完成' },
]

// 已落库的专注项只有 completed / abandoned 两态：
// 「未完成」对应 abandoned（放弃、未计入时长与目标），列表灰显
const PAGE_SIZE = 100

interface DailyFocusCardProps {
  date: string
}

export function DailyFocusCard({ date }: DailyFocusCardProps) {
  const [status, setStatus] = useState<StatusTab>('completed')
  const query = useFocusSessions({
    from: date,
    to: date,
    status: status === 'completed' ? 'completed' : 'abandoned',
    page: 1,
    pageSize: PAGE_SIZE,
  })
  const items = query.data?.items ?? []
  const total = query.data?.total ?? 0

  return (
    <section className="panel daily-record-card">
      <header className="panel-head">
        <h2 className="panel-title">专注记录</h2>
        {/* 独立「全部记录」页面暂不实现，按钮先占位 */}
        <button
          type="button"
          className="text-action daily-record-all"
          title="独立全部记录页待实现"
        >
          <ArrowUpRight className="daily-record-icon" size={13} aria-hidden="true" />
          全部记录
        </button>
      </header>

      <div className="record-filters">
        {STATUS_TABS.map((tab) => (
          <button
            key={tab.value}
            type="button"
            className={`tab${status === tab.value ? ' active' : ''}`}
            onClick={() => setStatus(tab.value)}
          >
            {tab.label}
          </button>
        ))}
      </div>

      {items.length === 0 ? (
        <div className="empty-state">
          <Clock size={20} strokeWidth={1.6} aria-hidden="true" />
          <span>{status === 'completed' ? '这天还没有已完成的专注项。' : '这天没有未完成的专注项。'}</span>
        </div>
      ) : (
        <ul className="record-list daily-record-list">
          {items.map((session) => (
            <li
              key={session.id}
              className={`record-item${status === 'pending' ? ' abandoned' : ''}`}
            >
              <span className="record-time">
                {new Date(session.startedAt).toLocaleTimeString('zh-CN', {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <span className="record-topic">{session.topicName}</span>
              <span className="record-minutes">
                {status === 'completed'
                  ? `${session.minutes} 分钟`
                  : `未完成 · 经过 ${session.elapsedMinutes} 分钟`}
              </span>
              <span className="record-status">
                {status === 'completed' ? '完成' : '未计入'}
              </span>
            </li>
          ))}
        </ul>
      )}

      {total > PAGE_SIZE && (
        <div className="daily-record-more">仅显示最近 {PAGE_SIZE} 条，共 {total} 条</div>
      )}
    </section>
  )
}
