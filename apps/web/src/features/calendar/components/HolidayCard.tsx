import { useState } from 'react'
import { ChevronDown, ChevronUp } from 'lucide-react'
import type { HolidayPeriod } from '../../../lib/holidays'
import { upcomingHoliday } from '../logic'
import '../calendar.css'

interface HolidayCardProps {
  year: number
  today: string
  periods: HolidayPeriod[]
}

function shortDate(date: string): string {
  const [, month, day] = date.split('-').map(Number)
  return `${month}月${day}日`
}

export function HolidayCard({ year, today, periods }: HolidayCardProps) {
  const [expanded, setExpanded] = useState(false)
  const next = upcomingHoliday(periods, today)

  return (
    <section className="cal-panel cal-side-panel">
      <h2 className="cal-panel-title">法定节假日</h2>
      {next ? (
        <>
          <p className="cal-countdown-main">
            {next.period.name}
            <span>{next.ongoing ? '假期中' : `还剩 ${next.daysLeft} 天`}</span>
          </p>
          <p className="cal-muted-line">
            {shortDate(next.period.start)} — {shortDate(next.period.end)}
          </p>
        </>
      ) : (
        <p className="cal-muted-line">
          {periods.length
            ? `${year} 年假期已结束，下一年安排待公布`
            : `${year} 年放假安排待公布`}
        </p>
      )}
      {periods.length > 0 && (
        <>
          <button
            type="button"
            className="cal-text-action"
            onClick={() => setExpanded((value) => !value)}
          >
            {expanded ? '收起当年假期' : '展开当年全部假期'}
            {expanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
          </button>
          {expanded && (
            <ul className="cal-period-list">
              {periods.map((period) => (
                <li key={period.name}>
                  <span>{period.name}</span>
                  <span>
                    {shortDate(period.start)} — {shortDate(period.end)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
