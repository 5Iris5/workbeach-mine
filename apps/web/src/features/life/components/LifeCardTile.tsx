import { useState } from 'react'
import { Check, Image as ImageIcon, Pencil, Trash2, X } from 'lucide-react'
import type { LifeCard } from '@workbeach/shared'
import { formatCardDate } from '../logic'

interface LifeCardTileProps {
  card: LifeCard
  onOpen: () => void
  onEdit: () => void
  onDelete: () => Promise<void>
}

export function LifeCardTile({ card, onOpen, onEdit, onDelete }: LifeCardTileProps) {
  const [confirming, setConfirming] = useState(false)

  return (
    <article className="life-card-tile">
      <div
        className="life-card-cover"
        role="button"
        tabIndex={0}
        onClick={onOpen}
        onKeyDown={(event) => {
          if (event.key === 'Enter' || event.key === ' ') {
            event.preventDefault()
            onOpen()
          }
        }}
      >
        {card.imageUrl ? (
          <img src={card.imageUrl} alt={card.title} loading="lazy" />
        ) : (
          <div className="life-card-cover-placeholder">
            <ImageIcon size={26} strokeWidth={1.5} />
          </div>
        )}
        <div className="life-card-tools" onClick={(event) => event.stopPropagation()}>
          <button
            type="button"
            className="life-card-tool"
            aria-label={`编辑${card.title}`}
            onClick={onEdit}
          >
            <Pencil size={13} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className="life-card-tool"
            aria-label={`删除${card.title}`}
            onClick={() => setConfirming(true)}
          >
            <Trash2 size={13} strokeWidth={1.9} />
          </button>
        </div>
      </div>

      <div className="life-card-body" onClick={onOpen}>
        <div className="life-card-date">{formatCardDate(card.date)}</div>
        <h3 className="life-card-title">{card.title}</h3>
        {card.tags.length > 0 && (
          <div className="life-card-tags">
            {card.tags.map((tag) => (
              <span className="life-tag" key={tag}>
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {confirming && (
        <div className="life-card-confirm" onClick={(event) => event.stopPropagation()}>
          <span>删除这篇文章？</span>
          <button
            type="button"
            className="life-card-confirm-yes"
            aria-label="确认删除"
            onClick={() => void onDelete()}
          >
            <Check size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="life-card-confirm-no"
            aria-label="取消删除"
            onClick={() => setConfirming(false)}
          >
            <X size={13} strokeWidth={2.2} />
          </button>
        </div>
      )}
    </article>
  )
}
