import { Pencil } from 'lucide-react'
import type { HealthCardState, HealthHabitKey } from '../logic'
import { HealthIcon } from './HealthIcon'

interface TodayCheckInCardProps {
  cards: HealthCardState[]
  doneCount: number
  onCardClick: (card: HealthCardState) => void
}

const EDITABLE_KEYS: HealthHabitKey[] = ['water', 'weigh']

export function TodayCheckInCard({
  cards,
  doneCount,
  onCardClick,
}: TodayCheckInCardProps) {
  return (
    <section className="health-card today-checkin">
      <header className="health-card-head">
        <h2 className="health-card-title">今日打卡</h2>
        <span className="today-checkin-count">
          {doneCount}/{cards.length}
        </span>
      </header>
      <div className="health-habit-grid">
        {cards.map((card) => (
          <button
            key={card.id}
            type="button"
            className={`health-habit-tile${card.done ? ' done' : ''}${
              card.key === 'exercise' ? ' disabled' : ''
            }`}
            onClick={() => onCardClick(card)}
            title={card.label}
            aria-label={`${card.name}：${card.label}`}
          >
            <span className="health-habit-icon">
              <HealthIcon name={card.key} />
            </span>
            <span className="health-habit-name">{card.name}</span>
            <span className="health-habit-label">
              {card.label}
              {EDITABLE_KEYS.includes(card.key) && (
                <Pencil size={11} strokeWidth={1.8} aria-hidden="true" />
              )}
            </span>
          </button>
        ))}
      </div>
    </section>
  )
}
