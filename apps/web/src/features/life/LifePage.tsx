import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { PenLine, Search, X } from 'lucide-react'
import { useSchedules } from '../schedules/hooks/useSchedules'
import { LifeCardTile } from './components/LifeCardTile'
import { DayTimeline } from './components/DayTimeline'
import { useDeleteLifeCard, useLifeCards } from './hooks'
import { collectTags, groupSchedulesByDay, stripHtml, todayIsoDate } from './logic'
import './life.css'

export function LifePage() {
  const navigate = useNavigate()
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [error, setError] = useState('')

  const cardsQuery = useLifeCards()
  const schedulesQuery = useSchedules()
  const deleteCard = useDeleteLifeCard()

  const cards = useMemo(() => cardsQuery.data ?? [], [cardsQuery.data])
  const tags = useMemo(() => collectTags(cards), [cards])
  const keyword = query.trim().toLowerCase()
  const filtered = useMemo(() => {
    return cards.filter((card) => {
      if (activeTag && !card.tags.includes(activeTag)) return false
      if (!keyword) return true
      return [card.title, stripHtml(card.content), ...card.tags]
        .join(' ')
        .toLowerCase()
        .includes(keyword)
    })
  }, [cards, activeTag, keyword])

  const days = useMemo(
    () => groupSchedulesByDay(schedulesQuery.data ?? [], todayIsoDate()),
    [schedulesQuery.data],
  )

  async function handleDelete(id: string) {
    setError('')
    try {
      await deleteCard.mutateAsync(id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试')
    }
  }

  return (
    <div className="life-page">
      <header className="life-header">
        <div>
          <p className="life-eyebrow">LIFE</p>
          <h1 className="life-title">生活</h1>
          <p className="life-subtitle">把日常写成图文，把安排留给时间轴。</p>
        </div>
        <Link className="life-write-btn" to="/life/edit">
          <PenLine size={15} strokeWidth={1.9} /> 写点什么
        </Link>
      </header>

      <div className="life-toolbar-row">
        <label className="life-search">
          <Search size={15} strokeWidth={1.9} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、正文或标签"
            aria-label="搜索生活文章"
          />
          {query && (
            <button
              type="button"
              className="life-search-clear"
              aria-label="清空搜索"
              onClick={() => setQuery('')}
            >
              <X size={13} strokeWidth={2} />
            </button>
          )}
        </label>
        <div className="life-tag-filters">
          <button
            type="button"
            className={`life-filter-chip${activeTag === null ? ' is-active' : ''}`}
            onClick={() => setActiveTag(null)}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              type="button"
              key={tag}
              className={`life-filter-chip${activeTag === tag ? ' is-active' : ''}`}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      {error && <p className="life-error">{error}</p>}

      <div className="life-layout">
        <div className="life-main">
          {cardsQuery.isLoading ? (
            <p className="life-empty">加载中…</p>
          ) : filtered.length === 0 ? (
            <div className="life-empty">
              <span>还没有这样的生活记录</span>
              <Link className="text-action" to="/life/edit">
                + 写第一篇
              </Link>
            </div>
          ) : (
            <div className="life-masonry">
              {filtered.map((card) => (
                <LifeCardTile
                  key={card.id}
                  card={card}
                  onOpen={() => navigate(`/life/${card.id}`)}
                  onEdit={() => navigate(`/life/edit/${card.id}`)}
                  onDelete={() => handleDelete(card.id)}
                />
              ))}
            </div>
          )}
        </div>

        <DayTimeline days={days} />
      </div>
    </div>
  )
}
