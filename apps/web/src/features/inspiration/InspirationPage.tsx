import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { PenLine, Search, X } from 'lucide-react'
import type { NoteInput } from '@workbeach/shared'
import { formatDate } from '../../lib/date'
import {
  useCreateNote,
  useDeleteNote,
  useNotes,
  useUpdateNote,
} from '../notes/hooks/useNotes'
import { NoteCardTile } from './components/NoteCardTile'
import { NoteFormPanel } from './components/NoteFormPanel'
import { NoteTimeline } from './components/NoteTimeline'
import { collectNoteTags, filterNotes, groupNotesByDay } from './logic'
import './inspiration.css'

const FALLBACK_COVERS = [
  '/life-cover-1.svg',
  '/life-cover-2.svg',
  '/life-cover-3.svg',
]

export function InspirationPage() {
  const notesQuery = useNotes()
  const createNote = useCreateNote()
  const updateNote = useUpdateNote()
  const deleteNote = useDeleteNote()
  const [creating, setCreating] = useState(false)
  const [query, setQuery] = useState('')
  const [activeTag, setActiveTag] = useState<string | null>(null)
  const [error, setError] = useState('')

  const notes = useMemo(() => notesQuery.data ?? [], [notesQuery.data])
  const tags = useMemo(() => collectNoteTags(notes), [notes])
  const filtered = useMemo(
    () => filterNotes(notes, query, activeTag),
    [notes, query, activeTag],
  )
  const days = useMemo(
    () => groupNotesByDay(notes, formatDate(new Date())),
    [notes],
  )
  const hasFilter = Boolean(query.trim() || activeTag)

  async function handleCreate(input: NoteInput) {
    await createNote.mutateAsync(input)
  }

  async function handleSave(id: string, input: NoteInput) {
    setError('')
    await updateNote.mutateAsync({ id, input })
  }

  async function handleDelete(id: string) {
    setError('')
    try {
      await deleteNote.mutateAsync(id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试')
    }
  }

  return (
    <div className="insp-page">
      <header className="insp-header">
        <div>
          <p className="insp-eyebrow">LIFE</p>
          <h1 className="insp-title">灵感</h1>
          <p className="insp-subtitle">
            在这里新建，或在今日页记下便签；只有「保存为一条记录」才会出现在这里。
          </p>
        </div>
        <button
          type="button"
          className="insp-write-btn"
          onClick={() => setCreating(true)}
        >
          <PenLine size={15} strokeWidth={1.9} /> 灵光一闪
        </button>
      </header>

      {error && <p className="insp-error">{error}</p>}

      <div className="insp-toolbar-row">
        <label className="insp-search">
          <Search size={15} strokeWidth={1.9} />
          <input
            value={query}
            onChange={(event) => setQuery(event.target.value)}
            placeholder="搜索标题、正文或标签"
            aria-label="搜索灵感"
          />
          {query && (
            <button
              type="button"
              className="insp-search-clear"
              aria-label="清空搜索"
              onClick={() => setQuery('')}
            >
              <X size={13} strokeWidth={2} />
            </button>
          )}
        </label>
        <div className="insp-tag-filters">
          <button
            type="button"
            className={`insp-filter-chip${activeTag === null ? ' is-active' : ''}`}
            onClick={() => setActiveTag(null)}
          >
            全部
          </button>
          {tags.map((tag) => (
            <button
              type="button"
              key={tag}
              className={`insp-filter-chip${activeTag === tag ? ' is-active' : ''}`}
              onClick={() => setActiveTag(activeTag === tag ? null : tag)}
            >
              {tag}
            </button>
          ))}
        </div>
      </div>

      <div className="insp-layout">
        <div className="insp-main">
          {notesQuery.isLoading ? (
            <p className="insp-empty">加载中…</p>
          ) : !creating && filtered.length === 0 ? (
            <div className="insp-empty">
              <span>
                {hasFilter
                  ? '没有符合条件的灵感'
                  : '还没有记录，点「灵光一闪」或在今日页点「保存为一条记录」'}
              </span>
              {hasFilter ? (
                <button
                  type="button"
                  className="insp-text-action"
                  onClick={() => {
                    setQuery('')
                    setActiveTag(null)
                  }}
                >
                  清空筛选
                </button>
              ) : (
                <Link className="insp-text-action" to="/today">
                  打开今日页
                </Link>
              )}
            </div>
          ) : (
            <div className="insp-masonry">
              {creating && (
                <NoteFormPanel
                  mode="create"
                  onCancel={() => setCreating(false)}
                  onSubmit={handleCreate}
                />
              )}
              {filtered.map((note, index) => (
                <NoteCardTile
                  key={note.id}
                  note={note}
                  fallbackCover={FALLBACK_COVERS[index % FALLBACK_COVERS.length]}
                  onSave={(input) => handleSave(note.id, input)}
                  onDelete={() => handleDelete(note.id)}
                />
              ))}
            </div>
          )}
        </div>

        <NoteTimeline days={days} />
      </div>
    </div>
  )
}
