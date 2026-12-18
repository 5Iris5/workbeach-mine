import { useEffect, useState } from 'react'
import { Check, X } from 'lucide-react'

export type HealthModalState =
  | {
      type: 'options'
      habitId: string
      title: string
      options: readonly string[]
      initial: string[]
    }
  | {
      type: 'number'
      habitId: string
      kind: 'water' | 'weigh'
      title: string
      unit: 'ml' | 'kg'
      initial?: number
      step?: number
    }
  | {
      type: 'reason'
      habitId: string
      date: string
      habitName: string
      weekdayLabel: string
      initial: string
    }
  | null

interface HealthModalProps {
  state: HealthModalState
  onClose: () => void
  onOptionsSubmit: (items: string[]) => void
  onNumberSubmit: (value: number | null) => void
  onReasonSubmit: (reason: string) => void
}

export function HealthModal({
  state,
  onClose,
  onOptionsSubmit,
  onNumberSubmit,
  onReasonSubmit,
}: HealthModalProps) {
  const [selected, setSelected] = useState<string[]>([])
  const [text, setText] = useState('')
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    setError(null)
    if (!state) return
    if (state.type === 'options') setSelected([...state.initial])
    if (state.type === 'number') {
      setText(state.initial !== undefined ? String(state.initial) : '')
    }
    if (state.type === 'reason') setText(state.initial)
  }, [state])

  useEffect(() => {
    if (!state) return
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKeyDown)
    return () => window.removeEventListener('keydown', onKeyDown)
  }, [state, onClose])

  if (!state) return null

  function toggleOption(option: string) {
    setSelected((current) =>
      current.includes(option)
        ? current.filter((item) => item !== option)
        : [...current, option],
    )
  }

  function submit() {
    if (!state) return
    if (state.type === 'options') {
      onOptionsSubmit(selected)
    } else if (state.type === 'number') {
      const trimmed = text.trim()
      if (trimmed === '') {
        onNumberSubmit(null)
      } else {
        const parsed = Number(trimmed)
        if (Number.isFinite(parsed) && parsed > 0) {
          onNumberSubmit(parsed)
        } else {
          setError('请输入大于 0 的数值')
        }
      }
    } else {
      onReasonSubmit(text.trim())
    }
  }

  return (
    <div
      className="health-modal-backdrop"
      role="presentation"
      onClick={(event) => {
        if (event.target === event.currentTarget) onClose()
      }}
    >
      <div className="health-modal" role="dialog" aria-modal="true">
        <header className="health-modal-head">
          <h3>
            {state.type === 'options'
              ? state.title
              : state.type === 'number'
                ? `填写${state.title}`
                : `${state.habitName} · ${state.weekdayLabel}未完成`}
          </h3>
          <button
            type="button"
            className="health-modal-close"
            aria-label="关闭"
            onClick={onClose}
          >
            <X size={16} strokeWidth={2} />
          </button>
        </header>

        {state.type === 'options' && (
          <div className="health-options">
            {state.options.map((option) => {
              const checked = selected.includes(option)
              return (
                <button
                  type="button"
                  key={option}
                  className={`health-option${checked ? ' checked' : ''}`}
                  onClick={() => toggleOption(option)}
                >
                  <span className={`health-check${checked ? ' checked' : ''}`}>
                    {checked && <Check size={12} strokeWidth={2.5} />}
                  </span>
                  <span>{option}</span>
                </button>
              )
            })}
          </div>
        )}

        {state.type === 'number' && (
          <label className="health-number-field">
            <input
              autoFocus
              type="number"
              min="0"
              step={state.step ?? 1}
              value={text}
              placeholder={`请输入${state.title}`}
              onChange={(event) => {
                setError(null)
                setText(event.target.value)
              }}
              onKeyDown={(event) => {
                if (event.key === 'Enter') submit()
              }}
            />
            <span>{state.unit}</span>
          </label>
        )}

        {state.type === 'reason' && (
          <label className="health-reason-field">
            <textarea
              autoFocus
              rows={3}
              maxLength={50}
              value={text}
              placeholder="写下未完成的原因（选填，最多 50 字）"
              onChange={(event) => setText(event.target.value)}
            />
            <span className="health-reason-count">{text.length}/50</span>
          </label>
        )}

        {error && <p className="health-modal-error">{error}</p>}

        <footer className="health-modal-foot">
          {state.type === 'reason' && state.initial && (
            <button
              type="button"
              className="health-modal-clear"
              onClick={() => onReasonSubmit('')}
            >
              清除原因
            </button>
          )}
          <span className="health-modal-spacer" />
          <button
            type="button"
            className="health-modal-cancel"
            onClick={onClose}
          >
            取消
          </button>
          <button
            type="button"
            className="health-modal-submit"
            onClick={submit}
          >
            保存
          </button>
        </footer>
      </div>
    </div>
  )
}
