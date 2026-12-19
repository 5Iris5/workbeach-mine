import { useState } from 'react'
import { Check, Pencil, Star, Trash2, X } from 'lucide-react'
import type { Note, NoteInput } from '@workbeach/shared'
import { formatNoteDate, formatNoteTime, noteHeadline, noteSummary } from '../logic'
import { NoteFormPanel } from './NoteFormPanel'

interface NoteCardTileProps {
  note: Note
  fallbackCover: string
  onSave: (input: NoteInput) => Promise<void>
  onDelete: () => Promise<void>
}

/** 卡片展示态 + 卡片内轻量编辑面板 */
export function NoteCardTile({ note, fallbackCover, onSave, onDelete }: NoteCardTileProps) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)

  if (editing) {
    return (
      <NoteFormPanel
        mode="edit"
        initial={{
          title: note.title,
          content: note.content,
          tags: note.tags ?? [],
          imageUrl: note.imageUrl,
        }}
        onCancel={() => setEditing(false)}
        onSubmit={onSave}
      />
    )
  }

  return (
    <article className="insp-card">
      <div className="insp-card-cover">
        <img src={note.imageUrl || fallbackCover} alt={noteHeadline(note)} loading="lazy" />
        {note.pinned && (
          <span className="insp-pin-badge" title="已置顶">
            <Star size={12} strokeWidth={2} />
          </span>
        )}
        <div className="insp-card-tools">
          <button
            type="button"
            className="insp-icon-btn"
            aria-label="编辑灵感"
            onClick={() => {
              setConfirming(false)
              setEditing(true)
            }}
          >
            <Pencil size={13} strokeWidth={1.9} />
          </button>
          <button
            type="button"
            className="insp-icon-btn"
            aria-label="删除灵感"
            onClick={() => setConfirming(true)}
          >
            <Trash2 size={13} strokeWidth={1.9} />
          </button>
        </div>
      </div>

      <div className="insp-card-body">
        <div className="insp-card-date">
          {formatNoteDate(note.createdAt)} · {formatNoteTime(note.createdAt)}
        </div>
        <h3 className="insp-card-title">{noteHeadline(note)}</h3>
        <p className="insp-card-text">{noteSummary(note)}</p>
        {(note.tags ?? []).length > 0 && (
          <div className="insp-card-tags">
            {(note.tags ?? []).map((tag) => (
              <span className="insp-tag" key={tag}>
                {tag}
              </span>
            ))}
          </div>
        )}
      </div>

      {confirming && (
        <div className="insp-card-confirm">
          <span>删除这条灵感？</span>
          <button
            type="button"
            className="insp-confirm-yes"
            aria-label="确认删除"
            onClick={() => void onDelete()}
          >
            <Check size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="insp-icon-btn"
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
