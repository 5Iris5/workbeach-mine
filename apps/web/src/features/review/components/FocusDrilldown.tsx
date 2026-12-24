import { useQuery } from '@tanstack/react-query'
import { API_ENDPOINTS } from '@workbeach/shared'
import type { FocusSession, PaginatedResponse } from '@workbeach/shared'
import { apiFetch } from '../../../lib/api-client'
import { formatMinutes } from '../logic'

interface FocusDrilldownProps {
  from: string
  to: string
  dateFilter: string | null
  topicFilter: string | null
  onClear: () => void
}

function formatClock(iso: string): string {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  return `${String(date.getHours()).padStart(2, '0')}:${String(date.getMinutes()).padStart(2, '0')}`
}

export function FocusDrilldown({ from, to, dateFilter, topicFilter, onClear }: FocusDrilldownProps) {
  const query = useQuery({
    queryKey: ['review', 'focus-records', from, to],
    queryFn: () =>
      apiFetch<PaginatedResponse<FocusSession>>(
        `${API_ENDPOINTS.focusSessions}?from=${encodeURIComponent(from)}&to=${encodeURIComponent(to)}&pageSize=100`,
      ),
    enabled: Boolean(dateFilter || topicFilter),
  })

  if (!dateFilter && !topicFilter) return null
  const rows = (query.data?.items ?? []).filter(
    (item) =>
      (!dateFilter || item.date === dateFilter) &&
      (!topicFilter || item.topicName === topicFilter),
  )
  const title = [dateFilter, topicFilter].filter(Boolean).join(' · ')

  return (
    <div className="review-drilldown">
      <div className="review-drilldown-head">
        <span>专注明细：{title}（{rows.length} 条）</span>
        <button type="button" className="review-link-btn" onClick={onClear}>清除筛选</button>
      </div>
      {query.isLoading && <p className="review-muted">加载中…</p>}
      {!query.isLoading && rows.length === 0 && (
        <p className="review-muted">该范围暂无专注记录</p>
      )}
      <ul className="review-drilldown-list">
        {rows.slice(0, 20).map((item) => (
          <li key={item.id} className={item.status === 'abandoned' ? 'is-abandoned' : ''}>
            <span className="review-drilldown-time">{item.date.slice(5)} {formatClock(item.startedAt)}</span>
            <span className="review-drilldown-topic">{item.topicName}</span>
            <span className="review-drilldown-duration">
              {item.status === 'abandoned'
                ? `放弃 · 经过 ${item.elapsedMinutes} 分钟 · 未计入`
                : formatMinutes(item.minutes)}
            </span>
          </li>
        ))}
      </ul>
    </div>
  )
}
