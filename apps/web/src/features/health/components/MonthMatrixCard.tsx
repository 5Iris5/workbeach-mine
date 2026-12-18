import { useMemo } from 'react'
import { CheckCircle2, ChevronLeft, ChevronRight, Download } from 'lucide-react'
import { HEALTH_HABITS, type HabitCheckIn } from '@workbeach/shared'

interface MonthMatrixCardProps {
  year: number
  month: number
  dayKeys: string[]
  checkIns: HabitCheckIn[]
  today: string
  onShiftMonth: (delta: number) => void
  onExport: () => void
}

export function MonthMatrixCard({
  year,
  month,
  dayKeys,
  checkIns,
  today,
  onShiftMonth,
  onExport,
}: MonthMatrixCardProps) {
  const doneKeys = useMemo(
    () =>
      new Set(
        checkIns
          .filter((item) => item.done)
          .map((item) => `${item.habitId}|${item.date}`),
      ),
    [checkIns],
  )

  return (
    <section className="health-card month-matrix">
      <header className="health-card-head matrix-head">
        <h2 className="health-card-title">月度习惯打卡矩阵</h2>
        <div className="matrix-tools">
          <div className="matrix-pager">
            <button
              type="button"
              aria-label="上一月"
              onClick={() => onShiftMonth(-1)}
            >
              <ChevronLeft size={16} />
            </button>
            <span className="matrix-month">
              {year}年{month}月
            </span>
            <button
              type="button"
              aria-label="下一月"
              onClick={() => onShiftMonth(1)}
            >
              <ChevronRight size={16} />
            </button>
          </div>
          <button
            type="button"
            className="matrix-export"
            onClick={onExport}
          >
            <Download size={14} strokeWidth={1.8} aria-hidden="true" />
            导出图片
          </button>
        </div>
      </header>
      <div className="matrix-scroll">
        <table className="matrix-table">
          <thead>
            <tr>
              <th className="matrix-name-col">习惯</th>
              {dayKeys.map((date) => (
                <th
                  key={date}
                  className={date === today ? 'matrix-today' : undefined}
                >
                  {Number(date.slice(-2))}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {HEALTH_HABITS.map((habit) => (
              <tr key={habit.id}>
                <th scope="row" className="matrix-name-col">
                  {habit.name}
                </th>
                {dayKeys.map((date) => {
                  const done = doneKeys.has(`${habit.id}|${date}`)
                  return (
                    <td key={date}>
                      {done ? (
                        <CheckCircle2
                          size={17}
                          strokeWidth={2.2}
                          className="matrix-check"
                          aria-label="已打卡"
                        />
                      ) : (
                        <span className="matrix-empty" aria-label="未打卡" />
                      )}
                    </td>
                  )
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  )
}
