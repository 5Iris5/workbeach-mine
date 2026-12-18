import { ChevronLeft, ChevronRight } from 'lucide-react'
import { shiftDate } from '../../../lib/date'

interface DateBarProps {
  date: string
  today: string
  readOnly: boolean
  onSelect: (date: string) => void
}

const WEEKDAYS = ['周日', '周一', '周二', '周三', '周四', '周五', '周六']

function labelOf(date: string): string {
  const [year, month, day] = date.split('-').map(Number)
  const weekday = new Date(year, month - 1, day).getDay()
  return `${year} 年 ${month} 月 ${day} 日 · ${WEEKDAYS[weekday]}`
}

export function DateBar({ date, today, readOnly, onSelect }: DateBarProps) {
  return (
    <div className="learning-datebar">
      <div className="datebar-nav">
        <button type="button" onClick={() => onSelect(shiftDate(date, -1))} aria-label="前一天">
          <ChevronLeft size={14} />
        </button>
        <input
          type="date"
          value={date}
          max={today}
          onChange={(event) => {
            if (event.target.value) onSelect(event.target.value)
          }}
          aria-label="选择日期"
        />
        <button
          type="button"
          disabled={date >= today}
          onClick={() => onSelect(shiftDate(date, 1))}
          aria-label="后一天"
        >
          <ChevronRight size={14} />
        </button>
        {date !== today && (
          <button type="button" className="datebar-today" onClick={() => onSelect(today)}>
            回到今天
          </button>
        )}
      </div>
      <div className="datebar-label">
        <span>{labelOf(date)}</span>
        {readOnly && <span className="datebar-readonly">历史视图 · 仅可查看</span>}
      </div>
    </div>
  )
}
