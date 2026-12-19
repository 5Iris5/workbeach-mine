import { yearProgress } from '../logic'
import '../calendar.css'

export function YearProgressCard({ today }: { today: string }) {
  const progress = yearProgress(today)
  return (
    <section className="cal-panel cal-year-progress">
      <h2 className="cal-panel-title">{progress.year} 年 · 第 {progress.dayOfYear} 天</h2>
      <p className="cal-progress-text">
        已过 {progress.passed} 天 · 还剩 {progress.remaining} 天
      </p>
      <div
        className="cal-progress-track"
        role="progressbar"
        aria-label={`${progress.year} 年已过 ${progress.passed} 天`}
        aria-valuenow={progress.passed}
        aria-valuemin={0}
        aria-valuemax={progress.totalDays}
      >
        <div
          className="cal-progress-fill"
          style={{ width: `${(progress.dayOfYear / progress.totalDays) * 100}%` }}
        />
      </div>
    </section>
  )
}
