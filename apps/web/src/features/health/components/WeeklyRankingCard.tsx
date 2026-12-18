import type { RankingRow } from '../logic'

export type RankingPeriod = 'week' | 'month' | 'year'

interface WeeklyRankingCardProps {
  rows: RankingRow[]
  period: RankingPeriod
  onPeriodChange: (period: RankingPeriod) => void
}

const PERIODS: { key: RankingPeriod; label: string }[] = [
  { key: 'week', label: '本周' },
  { key: 'month', label: '本月' },
  { key: 'year', label: '本年' },
]

const MEDAL_SRC: Record<number, string> = {
  1: '/medal-gold.svg',
  2: '/medal-silver.svg',
  3: '/medal-bronze.svg',
}

export function WeeklyRankingCard({
  rows,
  period,
  onPeriodChange,
}: WeeklyRankingCardProps) {
  return (
    <section className="health-card weekly-ranking">
      <header className="health-card-head">
        <h2 className="health-card-title">习惯打卡排行</h2>
        <div className="ranking-tabs">
          {PERIODS.map((item) => (
            <button
              key={item.key}
              type="button"
              className={`ranking-tab${period === item.key ? ' active' : ''}`}
              aria-pressed={period === item.key}
              onClick={() => onPeriodChange(item.key)}
            >
              {item.label}
            </button>
          ))}
        </div>
      </header>
      <ol className="ranking-list">
        {rows.map((row) => (
          <li className="ranking-row" key={row.id}>
            {MEDAL_SRC[row.rank] ? (
              <img
                className="ranking-medal"
                src={MEDAL_SRC[row.rank]}
                alt={`第${row.rank}名`}
                width={26}
                height={26}
              />
            ) : (
              <span className="ranking-index">{row.rank}</span>
            )}
            <span className="ranking-name">{row.name}</span>
            <span className="ranking-track">
              <span
                className="ranking-fill"
                style={{ width: `${row.percent}%` }}
              />
            </span>
            <span className="ranking-days">
              {row.count}/{row.totalDays}天
            </span>
          </li>
        ))}
      </ol>
    </section>
  )
}
