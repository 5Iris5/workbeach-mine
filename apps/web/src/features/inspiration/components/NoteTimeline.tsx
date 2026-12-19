import { Star } from 'lucide-react'
import type { NoteTimelineDay } from '../logic'
import { formatNoteTime, noteHeadline } from '../logic'

interface NoteTimelineProps {
  days: NoteTimelineDay[]
}

/** 只读：展示已保存的灵感记录（Today 便签或灵感页新建），按天由近到远 */
export function NoteTimeline({ days }: NoteTimelineProps) {
  return (
    <aside className="insp-timeline-panel" aria-label="灵感时间轴">
      <div className="insp-timeline-heading">
        <h2 className="panel-title">时间轴</h2>
        <span className="insp-timeline-hint">按天由近到远</span>
      </div>

      <div className="insp-timeline">
        {days.map((day) => (
          <section
            className={`insp-timeline-day${day.isToday ? ' is-today' : ''}`}
            key={day.date}
          >
            <span className="insp-timeline-dot" aria-hidden="true" />
            <div className="insp-timeline-date">
              <span className="insp-timeline-monthday">{day.monthDay}</span>
              <span className="insp-timeline-weekday">
                {day.isToday ? '今天 · ' : ''}
                {day.weekday}
              </span>
            </div>
            {day.items.length === 0 ? (
              <p className="insp-timeline-empty">还没有记下灵感</p>
            ) : (
              <ul className="insp-timeline-items">
                {day.items.map((note) => (
                  <li className="insp-timeline-item" key={note.id}>
                    <span className="insp-timeline-time">
                      {formatNoteTime(note.createdAt)}
                    </span>
                    <span className="insp-timeline-title">{noteHeadline(note)}</span>
                    {note.pinned && (
                      <Star
                        className="insp-timeline-pin"
                        size={12}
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
