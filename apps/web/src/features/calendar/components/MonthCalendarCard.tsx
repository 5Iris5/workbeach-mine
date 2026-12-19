import { ChevronLeft, ChevronRight } from 'lucide-react'
import { monthCells } from '../logic'
import '../calendar.css'

const WEEKDAYS = ['一', '二', '三', '四', '五', '六', '日']

interface MonthCalendarCardProps {
  year: number
  month: number
  today: string
  selectedDate: string
  activityDates: Set<string>
  holidayDates: Set<string>
  onSelectDate: (date: string) => void
  onPrevMonth: () => void
  onNextMonth: () => void
}

export function MonthCalendarCard({
  year,
  month,
  today,
  selectedDate,
  activityDates,
  holidayDates,
  onSelectDate,
  onPrevMonth,
  onNextMonth,
}: MonthCalendarCardProps) {
  const cells = monthCells(year, month, today)

  return (
    <section className="cal-panel cal-month-panel">
      <header className="cal-card-head">
        <h2 className="cal-panel-title">当年月历</h2>
        <div className="cal-month-switch">
          <button
            type="button"
            className="cal-icon-btn"
            aria-label="上一个月"
            onClick={onPrevMonth}
          >
            <ChevronLeft size={15} strokeWidth={1.9} />
          </button>
          <span className="cal-month-label">
            {year} 年 {month} 月
          </span>
          <button
            type="button"
            className="cal-icon-btn"
            aria-label="下一个月"
            onClick={onNextMonth}
          >
            <ChevronRight size={15} strokeWidth={1.9} />
          </button>
        </div>
      </header>

      <div className="cal-week-row">
        {WEEKDAYS.map((label) => (
          <span key={label} className="cal-week-label">
            {label}
          </span>
        ))}
      </div>
      <div className="cal-day-grid">
        {cells.map((cell, index) => {
          if (!cell.date) return <span key={`blank-${index}`} className="cal-day-cell" />
          const hasActivity = activityDates.has(cell.date)
          const hasHoliday = holidayDates.has(cell.date)
          const selected = cell.date === selectedDate
          return (
            <button
              key={cell.date}
              type="button"
              className={`cal-day-cell${cell.isToday ? ' is-today' : ''}${selected ? ' is-selected' : ''}`}
              aria-label={`${cell.date}${hasActivity ? '，有任务或日程' : ''}${hasHoliday ? '，有节假日或纪念日' : ''}`}
              aria-pressed={selected}
              onClick={() => onSelectDate(cell.date!)}
            >
              <span className="cal-day-num">{cell.day}</span>
              <span className="cal-day-dots">
                {hasActivity && <i className="cal-dot cal-dot-activity" />}
                {hasHoliday && <i className="cal-dot cal-dot-holiday" />}
              </span>
            </button>
          )
        })}
      </div>

      <div className="cal-legend">
        <span className="cal-legend-item">
          <i className="cal-dot cal-dot-activity" /> 任务 / 日程
        </span>
        <span className="cal-legend-item">
          <i className="cal-dot cal-dot-holiday" /> 节假日 / 纪念日
        </span>
      </div>
      <p className="cal-month-hint">点选某天查看下方当日回顾</p>
    </section>
  )
}
