import { X } from 'lucide-react'
import type { WeekDay } from '../../../lib/date'
import type { MissedRow } from '../logic'

interface WeeklyMissedCardProps {
  rows: MissedRow[]
  weekDays: WeekDay[]
  onOpenReason: (payload: {
    habitId: string
    habitName: string
    date: string
    weekdayLabel: string
    initial: string
  }) => void
}

export function WeeklyMissedCard({
  rows,
  weekDays,
  onOpenReason,
}: WeeklyMissedCardProps) {
  return (
    <section className="health-card weekly-missed">
      <header className="health-card-head">
        <h2 className="health-card-title">本周未完成习惯</h2>
      </header>
      <div className="missed-table-wrap">
        <table className="missed-table">
          <thead>
            <tr>
              <th>习惯</th>
              {weekDays.map((day) => (
                <th key={day.key}>周{day.weekdayLabel}</th>
              ))}
              <th>原因</th>
            </tr>
          </thead>
          <tbody>
            {rows.map((row) => (
              <tr key={row.id}>
                <th scope="row">{row.name}</th>
                {row.cells.map((cell, index) => (
                  <td key={cell.date}>
                    {cell.missed && (
                      <button
                        type="button"
                        className={`missed-mark${cell.reason ? ' has-reason' : ''}`}
                        title={cell.reason ?? '点击填写未完成原因'}
                        aria-label={`${row.name} 周${weekDays[index].weekdayLabel} 未完成${
                          cell.reason ? `：${cell.reason}` : '，点击填写原因'
                        }`}
                        onClick={() =>
                          onOpenReason({
                            habitId: row.id,
                            habitName: row.name,
                            date: cell.date,
                            weekdayLabel: `周${weekDays[index].weekdayLabel}`,
                            initial: cell.reason ?? '',
                          })
                        }
                      >
                        <X size={14} strokeWidth={2.4} />
                        {cell.reason && <span className="missed-reason-dot" />}
                      </button>
                    )}
                  </td>
                ))}
                <td className="missed-reasons">
                  <div className="missed-reason-list">
                    {row.reasons.map((reason) => (
                      <button
                        key={reason.date}
                        type="button"
                        className="missed-reason-chip"
                        title="点击编辑原因"
                        onClick={() =>
                          onOpenReason({
                            habitId: row.id,
                            habitName: row.name,
                            date: reason.date,
                            weekdayLabel: reason.weekdayLabel,
                            initial: reason.reason,
                          })
                        }
                      >
                        {reason.weekdayLabel}：{reason.reason}
                      </button>
                    ))}
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
