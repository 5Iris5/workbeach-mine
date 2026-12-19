import { useEffect, useRef, useState } from 'react'
import { Star, X } from 'lucide-react'
import { useCreateNote, useNotes, useSetNotePinned } from '../../notes/hooks/useNotes'

interface FloatingNoteProps {
  open: boolean
  onClose: () => void
}

export function FloatingNote({ open, onClose }: FloatingNoteProps) {
  const [draft, setDraft] = useState('')
  const notesQuery = useNotes({ limit: 10 })
  const createNote = useCreateNote()
  const setPinned = useSetNotePinned()
  const panelRef = useRef<HTMLDivElement>(null)
  const dragRef = useRef({ x: 0, y: 0, left: 0, top: 0 })
  const [position, setPosition] = useState({ left: 0, top: 0 })

  useEffect(() => {
    if (!open) return
    setPosition({
      left: Math.max(16, window.innerWidth - 360),
      top: 120,
    })
  }, [open])

  function onDragStart(event: React.PointerEvent) {
    dragRef.current = {
      x: event.clientX,
      y: event.clientY,
      left: position.left,
      top: position.top,
    }
    const move = (moveEvent: PointerEvent) => {
      setPosition({
        left: dragRef.current.left + moveEvent.clientX - dragRef.current.x,
        top: dragRef.current.top + moveEvent.clientY - dragRef.current.y,
      })
    }
    const up = () => {
      window.removeEventListener('pointermove', move)
      window.removeEventListener('pointerup', up)
    }
    window.addEventListener('pointermove', move)
    window.addEventListener('pointerup', up)
  }

  async function handleSave() {
    const content = draft.trim()
    if (!content) return
    await createNote.mutateAsync({ content })
    setDraft('')
  }

  if (!open) return null

  return (
    <div
      className="floating-note"
      ref={panelRef}
      style={{ left: position.left, top: position.top }}
    >
      <div
        className="floating-note-head"
        onPointerDown={onDragStart}
      >
        <span>浮动便签</span>
        <button type="button" aria-label="关闭浮动便签" onClick={onClose}>
          <X size={16} strokeWidth={2} />
        </button>
      </div>
      <textarea
        value={draft}
        onChange={(event) => setDraft(event.target.value)}
        placeholder="写点什么，保存后会进入灵感时间轴…"
        rows={4}
      />
      <div className="floating-note-actions">
        <button type="button" className="primary-btn" onClick={() => void handleSave()}>
          保存为一条记录
        </button>
      </div>
      <ul className="floating-note-list">
        {(notesQuery.data ?? []).slice(0, 5).map((note) => (
          <li key={note.id}>
            <button
              type="button"
              className={note.pinned ? 'pin active' : 'pin'}
              aria-label={note.pinned ? '取消置顶' : '置顶'}
              onClick={() =>
                setPinned.mutate({ id: note.id, pinned: !note.pinned })
              }
            >
              <Star size={13} strokeWidth={1.9} />
            </button>
            <span>{note.content}</span>
          </li>
        ))}
      </ul>
    </div>
  )
}
