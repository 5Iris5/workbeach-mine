import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, Check, Pencil, Trash2, X } from 'lucide-react'
import { useDeleteLifeCard, useLifeCard } from './hooks'
import { formatCardDate, sanitizeHtml, weekdayLabel } from './logic'
import './life.css'

export function LifeArticlePage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const query = useLifeCard(id)
  const deleteCard = useDeleteLifeCard()
  const [confirming, setConfirming] = useState(false)
  const [error, setError] = useState('')

  async function handleDelete() {
    if (!id) return
    setError('')
    try {
      await deleteCard.mutateAsync(id)
      navigate('/life')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试')
    }
  }

  if (query.isLoading) {
    return (
      <div className="life-page life-article-page">
        <p className="life-empty">加载中…</p>
      </div>
    )
  }

  const card = query.data
  if (!card) {
    return (
      <div className="life-page life-article-page">
        <p className="life-empty">
          没有找到这篇文章 <Link className="text-action" to="/life">返回生活</Link>
        </p>
      </div>
    )
  }

  return (
    <div className="life-page life-article-page">
      <header className="life-editor-bar">
        <div className="life-editor-bar-left">
          <Link className="life-back-btn" to="/life" aria-label="返回生活页">
            <ArrowLeft size={16} strokeWidth={1.9} />
          </Link>
          <span className="life-editor-bar-title">生活文章</span>
        </div>
        <div className="life-editor-bar-actions">
          {confirming ? (
            <span className="life-article-confirm">
              <span>删除文章？</span>
              <button
                type="button"
                className="life-card-confirm-yes"
                aria-label="确认删除"
                onClick={() => void handleDelete()}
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
            </span>
          ) : (
            <>
              <button
                type="button"
                className="text-btn life-article-delete"
                onClick={() => setConfirming(true)}
              >
                <Trash2 size={13} strokeWidth={1.9} /> 删除
              </button>
              <Link className="life-save-btn" to={`/life/edit/${card.id}`}>
                <Pencil size={13} strokeWidth={1.9} /> 编辑
              </Link>
            </>
          )}
        </div>
      </header>

      {error && <p className="life-error life-editor-error">{error}</p>}

      <article className="life-article-sheet">
        {card.imageUrl && (
          <div className="life-article-cover">
            <img src={card.imageUrl} alt={card.title} />
          </div>
        )}
        <div className="life-article-meta">
          <span>{formatCardDate(card.date)}</span>
          <span className="life-article-weekday">{weekdayLabel(card.date)}</span>
        </div>
        <h1 className="life-article-title">{card.title}</h1>
        {card.tags.length > 0 && (
          <div className="life-card-tags life-article-tags">
            {card.tags.map((tag) => (
              <Link className="life-tag" to="/life" key={tag}>
                {tag}
              </Link>
            ))}
          </div>
        )}
        <div
          className="life-prose life-prose-article"
          dangerouslySetInnerHTML={{ __html: sanitizeHtml(card.content) }}
        />
      </article>
    </div>
  )
}
