import { ArrowUpRight, Eye, EyeOff } from 'lucide-react'
import { getWeekDays } from '../../../lib/date'
import { useTasks } from '../../tasks/hooks/useTasks'

interface WeekCalendarCardProps {
  hidden: boolean
  onToggleHidden: () => void
}

export function WeekCalendarCard({
  hidden,
  onToggleHidden,
}: WeekCalendarCardProps) {
  const days = getWeekDays()
  const from = days[0].key
  const to = days[6].key
  const tasksQuery = useTasks({ from, to, categories: ['study', 'work'] })
  const tasks = tasksQuery.data ?? []
  const todayKey = days.find((day) => day.isToday)?.key
  const todayTaskCount = tasks.filter((task) => task.focusDate === todayKey).length

  return (
    <section className={`panel calendar-panel${hidden ? ' panel-hidden' : ''}`}>
      <header className="panel-head">
        <h2 className="panel-title">本周日历</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label={hidden ? '显示本周日历' : '隐藏本周日历'}
          onClick={onToggleHidden}
        >
          {hidden ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
      </header>

      {!hidden && (
        <>
          <div className="week-strip">
            {days.map((day) => {
              const hasEvent = tasks.some((task) => task.focusDate === day.key)
              return (
                <div key={day.key} className={`week-day${day.isToday ? ' is-today' : ''}`}>
                  <span className="week-label">{day.weekdayLabel}</span>
                  <span className="week-number">{day.day}</span>
                  <span className={`week-dot${hasEvent ? ' active' : ''}`} />
                </div>
              )
            })}
          </div>
          <div className="panel-foot">
            <span>
              {todayTaskCount > 0
                ? `今日 ${todayTaskCount} 项任务 · 保持节奏`
                : '今日无任务 · 日程留白'}
            </span>
            <a className="text-action" href="/calendar">
              完整日历 <ArrowUpRight size={12} />
            </a>
          </div>
        </>
      )}
    </section>
  )
}
