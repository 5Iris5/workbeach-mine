import type { RankingRow } from '../logic'

interface WeeklyRankingCardProps {
  rows: RankingRow[]
}

export function WeeklyRankingCard({ rows }: WeeklyRankingCardProps) {
  return (
    <section className="health-card weekly-ranking">
      <header className="health-card-head">
        <h2 className="health-card-title">本周习惯打卡排行</h2>
      </header>
      <ol className="ranking-list">
        {rows.map((row) => (
          <li className="ranking-row" key={row.id}>
            <span className={`ranking-index${row.rank === 1 ? ' first' : ''}`}>
              {row.rank}
            </span>
            <span className="ranking-name">{row.name}</span>
            <span className="ranking-track">
              <span
                className="ranking-fill"
                style={{ width: `${row.percent}%` }}
              />
            </span>
            <span className="ranking-days">{row.count}天</span>
          </li>
        ))}
      </ol>
    </section>
  )
}
