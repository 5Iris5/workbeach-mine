import type { FocusSummary } from '@workbeach/shared'
import { Check, MoonStar, Sun, Sunrise } from 'lucide-react'

interface CheckInCardProps {
  summary?: FocusSummary
}

/** 每个时段一个语义图标，点亮时由 .checkin-slot.lit 控制底色与图标颜色 */
const SLOTS = [
  { key: 'morning', label: '上午', range: '06:00 – 12:00', icon: Sunrise },
  { key: 'afternoon', label: '下午', range: '12:00 – 18:00', icon: Sun },
  { key: 'evening', label: '晚上', range: '18:00 – 06:00', icon: MoonStar },
] as const

export function CheckInCard({ summary }: CheckInCardProps) {
  const slots = summary?.checkInSlots
  const lit = slots
    ? SLOTS.filter((slot) => slots[slot.key]).length
    : 0

  return (
    <section className="panel checkin-card">
      <header className="panel-head">
        <h2 className="panel-title">三段式打卡</h2>
        <span className="checkin-count">{lit}/3</span>
      </header>
      <p className="checkin-hint">完成一个番茄即点亮对应时段</p>
      <div className="checkin-slots">
        {SLOTS.map((slot) => {
          const Icon = slot.icon
          const isLit = Boolean(slots?.[slot.key])
          return (
            <div
              key={slot.key}
              className={`checkin-slot${isLit ? ' lit' : ''}`}
            >
              {isLit && (
                <span className="slot-check" aria-hidden="true">
                  <Check size={10} strokeWidth={3} />
                </span>
              )}
              <div className="slot-mark">
                <Icon size={20} strokeWidth={1.8} />
              </div>
              <div className="slot-label">{slot.label}</div>
              <div className="slot-range">{slot.range}</div>
            </div>
          )
        })}
      </div>
    </section>
  )
}
