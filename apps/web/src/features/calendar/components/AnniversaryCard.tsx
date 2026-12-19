import { useState } from 'react'
import type { Anniversary } from '@workbeach/shared'
import { Check, Pencil, Plus, Trash2, X } from 'lucide-react'
import {
  useCreateAnniversary,
  useDeleteAnniversary,
  useUpdateAnniversary,
} from '../hooks'
import { upcomingAnniversaries } from '../logic'
import '../calendar.css'

interface AnniversaryCardProps {
  today: string
  anniversaries: Anniversary[]
}

export function AnniversaryCard({ today, anniversaries }: AnniversaryCardProps) {
  const createAnniversary = useCreateAnniversary()
  const updateAnniversary = useUpdateAnniversary()
  const deleteAnniversary = useDeleteAnniversary()

  const [formOpen, setFormOpen] = useState(false)
  const [editing, setEditing] = useState<Anniversary | null>(null)
  const [title, setTitle] = useState('')
  const [date, setDate] = useState('')
  const [repeatYearly, setRepeatYearly] = useState(true)
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const [confirmId, setConfirmId] = useState<string | null>(null)

  const nearest = upcomingAnniversaries(anniversaries, today, 3)

  function openCreate() {
    setEditing(null)
    setTitle('')
    setDate('')
    setRepeatYearly(true)
    setNote('')
    setError('')
    setFormOpen(true)
  }

  function openEdit(item: Anniversary) {
    setEditing(item)
    setTitle(item.title)
    setDate(item.date)
    setRepeatYearly(item.repeatYearly)
    setNote(item.note ?? '')
    setError('')
    setFormOpen(true)
  }

  async function handleSave() {
    if (!title.trim() || !date) {
      setError('名称和日期不能为空')
      return
    }
    setError('')
    const payload = {
      title: title.trim(),
      date,
      repeatYearly,
      note: note.trim() || null,
    }
    try {
      if (editing) await updateAnniversary.mutateAsync({ id: editing.id, input: payload })
      else await createAnniversary.mutateAsync(payload)
      setFormOpen(false)
      setEditing(null)
    } catch {
      setError('保存失败，请重试')
    }
  }

  return (
    <section className="cal-panel cal-side-panel">
      <header className="cal-card-head">
        <h2 className="cal-panel-title">重要纪念日</h2>
        <button
          type="button"
          className="cal-icon-btn"
          aria-label="新增纪念日"
          title="新增纪念日"
          onClick={openCreate}
        >
          <Plus size={15} strokeWidth={1.9} />
        </button>
      </header>

      {nearest.length === 0 && !formOpen ? (
        <p className="cal-muted-line">还没有纪念日，记下那些值得期待的日子。</p>
      ) : (
        <ul className="cal-anniversary-list">
          {nearest.map(({ item, nextDate, daysLeft }) => (
            <li key={item.id} className="cal-anniversary-row">
              <div className="cal-anniversary-info">
                <span className="cal-anniversary-title">{item.title}</span>
                <span className="cal-anniversary-meta">
                  {nextDate.slice(5).replace('-', '/')} ·{' '}
                  {daysLeft === 0 ? '就是今天' : `还剩 ${daysLeft} 天`}
                  {item.repeatYearly ? ' · 每年' : ''}
                </span>
              </div>
              {confirmId === item.id ? (
                <span className="cal-row-confirm">
                  <button
                    type="button"
                    className="cal-icon-btn is-danger"
                    aria-label="确认删除"
                    onClick={() => {
                      void deleteAnniversary.mutateAsync(item.id)
                      setConfirmId(null)
                    }}
                  >
                    <Check size={13} strokeWidth={2.2} />
                  </button>
                  <button
                    type="button"
                    className="cal-icon-btn"
                    aria-label="取消删除"
                    onClick={() => setConfirmId(null)}
                  >
                    <X size={13} strokeWidth={2.2} />
                  </button>
                </span>
              ) : (
                <span className="cal-row-actions">
                  <button
                    type="button"
                    className="cal-icon-btn"
                    aria-label={`编辑${item.title}`}
                    onClick={() => openEdit(item)}
                  >
                    <Pencil size={13} strokeWidth={1.8} />
                  </button>
                  <button
                    type="button"
                    className="cal-icon-btn"
                    aria-label={`删除${item.title}`}
                    onClick={() => setConfirmId(item.id)}
                  >
                    <Trash2 size={13} strokeWidth={1.8} />
                  </button>
                </span>
              )}
            </li>
          ))}
        </ul>
      )}

      {!formOpen && anniversaries.length > 0 && (
        <button type="button" className="cal-text-action" onClick={openCreate}>
          新增纪念日 <Plus size={12} />
        </button>
      )}

      {formOpen && (
        <form
          className="cal-edit-form"
          onSubmit={(event) => {
            event.preventDefault()
            void handleSave()
          }}
        >
          <div className="cal-edit-head">
            <span>{editing ? '编辑纪念日' : '新建纪念日'}</span>
            <button
              type="button"
              className="cal-icon-btn"
              aria-label="取消编辑"
              onClick={() => setFormOpen(false)}
            >
              <X size={14} strokeWidth={2} />
            </button>
          </div>
          <label className="cal-edit-field">
            <span>名称</span>
            <input
              autoFocus
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="如 妈妈生日"
              aria-label="纪念日名称"
            />
          </label>
          <label className="cal-edit-field">
            <span>日期</span>
            <input
              type="date"
              value={date}
              onChange={(event) => setDate(event.target.value)}
              aria-label="纪念日日期"
            />
          </label>
          <label className="cal-check-row">
            <input
              type="checkbox"
              className="cal-checkbox"
              checked={repeatYearly}
              onChange={(event) => setRepeatYearly(event.target.checked)}
            />
            每年重复
          </label>
          <label className="cal-edit-field">
            <span>备注（可选）</span>
            <input
              value={note}
              onChange={(event) => setNote(event.target.value)}
              placeholder="写点什么"
              aria-label="纪念日备注"
            />
          </label>
          {error && <p className="cal-edit-error">{error}</p>}
          <div className="cal-edit-actions">
            <button
              type="button"
              className="cal-btn-ghost"
              onClick={() => setFormOpen(false)}
            >
              取消
            </button>
            <button type="submit" className="cal-btn-primary">
              <Check size={13} strokeWidth={2.2} /> 保存
            </button>
          </div>
        </form>
      )}
    </section>
  )
}
