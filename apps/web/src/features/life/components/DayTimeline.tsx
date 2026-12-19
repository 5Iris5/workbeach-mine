import { CheckCircle2 } from 'lucide-react'
import type { TimelineDay } from '../logic'

interface DayTimelineProps {
  days: TimelineDay[]
}

/** 只读：按天为节点、由近到远展示日程；写入统一在 Today 今日安排 */
export function DayTimeline({ days }: DayTimelineProps) {
  return (
    <aside className="life-timeline-panel" aria-label="按天时间轴">
      <div className="life-timeline-heading">
        <h2 className="panel-title">时间轴</h2>
        <span className="life-timeline-hint">由近到远</span>
      </div>

      <div className="life-timeline">
        {days.map((day) => (
          <section
            className={`life-timeline-day${day.isToday ? ' is-today' : ''}`}
            key={day.date}
          >
            <span className="life-timeline-dot" aria-hidden="true" />
            <div className="life-timeline-date">
              <span className="life-timeline-monthday">{day.monthDay}</span>
              <span className="life-timeline-weekday">
                {day.isToday ? '今天 · ' : ''}
                {day.weekday}
              </span>
            </div>
            {day.items.length === 0 ? (
              <p className="life-timeline-empty">暂无安排</p>
            ) : (
              <ul className="life-timeline-items">
                {day.items.map((item) => (
                  <li className="life-timeline-item" key={item.id}>
                    <span className="life-timeline-time">
                      {item.allDay ? '全天' : item.startTime ?? ''}
                    </span>
                    <span className="life-timeline-title">{item.title}</span>
                    {item.done && (
                      <CheckCircle2
                        className="life-timeline-done"
                        size={14}
                        strokeWidth={2}
                      />
                    )}
                  </li>
                ))}
              </ul>
            )}
          </section>
        ))}
      </div>
    </aside>
  )
}
