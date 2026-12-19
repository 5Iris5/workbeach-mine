import { useEffect, useRef, useState } from 'react'
import type { AnnualGoalBlock } from '@workbeach/shared'
import { Check, Pencil, PenLine, X } from 'lucide-react'
import { sanitizeGoalBlocks } from '../logic'
import '../calendar.css'

type BlockType = 'text' | 'check'

export interface GoalDocSavePayload {
  blocks: AnnualGoalBlock[]
  /** 仅 mode='create' 时有效 */
  year?: number
}

interface GoalDocEditorProps {
  blocks: AnnualGoalBlock[]
  /** edit=覆盖已有清单卡片，create=瀑布流里的一张新卡片 */
  mode?: 'create' | 'edit'
  year?: number
  /** create 时可选的年份（已排除已有清单的年份） */
  yearOptions?: number[]
  onCancel: () => void
  onSave: (payload: GoalDocSavePayload) => Promise<void>
}

function newBlockId(): string {
  return globalThis.crypto?.randomUUID?.() ?? `goal-${Date.now()}-${Math.random()}`
}

function emptyLine(type: BlockType): AnnualGoalBlock {
  return { id: newBlockId(), type, text: '', checked: type === 'check' ? false : undefined }
}

/**
 * 年度清单卡片级编辑区：整张卡片覆盖展示态，日历页与 /calendar/goals 共用。
 * 备忘录式连续输入，回车自动续行，一口气写完整年目标。
 */
export function GoalDocEditor({
  blocks,
  mode = 'edit',
  year,
  yearOptions,
  onCancel,
  onSave,
}: GoalDocEditorProps) {
  const isCreate = mode === 'create'
  const [draft, setDraft] = useState<AnnualGoalBlock[]>(() =>
    blocks.length > 0 ? blocks.map((block) => ({ ...block })) : [emptyLine('check')],
  )
  const [format, setFormat] = useState<BlockType>(() => blocks.at(-1)?.type ?? 'check')
  const [focusId, setFocusId] = useState<string | null>(() => draft[0]?.id ?? null)
  const [selectedYear, setSelectedYear] = useState(
    () => year ?? yearOptions?.[0] ?? new Date().getFullYear(),
  )
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const inputRefs = useRef(new Map<string, HTMLInputElement>())

  useEffect(() => {
    if (!focusId) return
    const el = inputRefs.current.get(focusId)
    if (el) el.focus()
  }, [focusId])

  function patch(id: string, next: Partial<AnnualGoalBlock>) {
    setDraft((current) =>
      current.map((block) => (block.id === id ? { ...block, ...next } : block)),
    )
  }

  function changeType(id: string, type: BlockType) {
    setDraft((current) =>
      current.map((block) =>
        block.id === id
          ? {
              ...block,
              type,
              checked: type === 'check' ? Boolean(block.checked) : undefined,
            }
          : block,
      ),
    )
  }

  /** 顶部格式选择：作用于当前正在写的行，并作为之后回车新行的格式 */
  function chooseFormat(type: BlockType) {
    setFormat(type)
    if (focusId) changeType(focusId, type)
  }

  /** 行尾类型标记可点：单独切换这一行的类型，不必先聚焦再造新行 */
  function toggleLineType(id: string) {
    const block = draft.find((item) => item.id === id)
    if (!block) return
    const next: BlockType = block.type === 'check' ? 'text' : 'check'
    changeType(id, next)
    setFormat(next)
    setFocusId(id)
  }

  function insertAfter(id: string) {
    const line = emptyLine(format)
    setDraft((current) => {
      const index = current.findIndex((block) => block.id === id)
      const next = [...current]
      next.splice(index + 1, 0, line)
      return next
    })
    setFocusId(line.id)
  }

  function removeLine(id: string) {
    const index = draft.findIndex((block) => block.id === id)
    if (draft.length === 1) {
      const line = emptyLine(format)
      setDraft([line])
      setFocusId(line.id)
      return
    }
    const neighbor = draft[index - 1] ?? draft[index + 1]
    setDraft(draft.filter((block) => block.id !== id))
    setFocusId(neighbor?.id ?? null)
  }

  function handleKeyDown(event: React.KeyboardEvent<HTMLInputElement>, id: string) {
    if (event.nativeEvent.isComposing) return
    if (event.key === 'Enter') {
      event.preventDefault()
      insertAfter(id)
      return
    }
    if (event.key === 'Backspace' && !draft.find((block) => block.id === id)?.text) {
      event.preventDefault()
      removeLine(id)
      return
    }
    const index = draft.findIndex((block) => block.id === id)
    if (event.key === 'ArrowUp' && index > 0) {
      event.preventDefault()
      setFocusId(draft[index - 1].id)
    }
    if (event.key === 'ArrowDown' && index < draft.length - 1) {
      event.preventDefault()
      setFocusId(draft[index + 1].id)
    }
  }

  async function handleSave() {
    const nextBlocks = sanitizeGoalBlocks(draft)
    if (isCreate && nextBlocks.length === 0) {
      setError('至少写一行内容')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSave({
        blocks: nextBlocks,
        year: isCreate ? selectedYear : undefined,
      })
      onCancel()
    } catch {
      setError('保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className={`cal-panel cal-side-panel cal-goal-editor-card${isCreate ? ' is-create' : ''}`}>
      <div className="cal-edit-head">
        <span className="cal-edit-heading">
          {isCreate ? <PenLine size={13} strokeWidth={1.9} /> : <Pencil size={13} strokeWidth={1.9} />}
          {isCreate ? '新增年度清单' : `编辑 ${year ?? ''} 年度清单`}
        </span>
        <button
          type="button"
          className="cal-icon-btn"
          aria-label={isCreate ? '取消新建' : '取消编辑'}
          onClick={onCancel}
        >
          <X size={14} strokeWidth={2} />
        </button>
      </div>

      {isCreate && (
        <label className="cal-goal-year-row">
          <span>年份</span>
          <select
            className="cal-block-type"
            value={selectedYear}
            onChange={(event) => setSelectedYear(Number(event.target.value))}
            aria-label="清单年份"
          >
            {(yearOptions?.length ? yearOptions : [selectedYear]).map((option) => (
              <option key={option} value={option}>{option} 年</option>
            ))}
          </select>
        </label>
      )}

      <div className="cal-goal-editor-toolbar">
        <select
          className="cal-block-type"
          value={format}
          onChange={(event) => chooseFormat(event.target.value as BlockType)}
          aria-label="输入格式"
        >
          <option value="check">项</option>
          <option value="text">标签</option>
        </select>
        <span className="cal-editor-hint">回车续行 · 行尾可切换类型</span>
      </div>

      <div className="cal-goal-edit-lines">
        {draft.map((block) => (
          <div key={block.id} className={`cal-goal-edit-line is-${block.type}`}>
            {block.type === 'check' && (
              <button
                type="button"
                className={`cal-checkbox${block.checked ? ' is-checked' : ''}`}
                aria-label={block.checked ? '取消勾选' : '勾选'}
                aria-pressed={Boolean(block.checked)}
                onClick={() => patch(block.id, { checked: !block.checked })}
              >
                {block.checked && <Check size={12} strokeWidth={2.5} />}
              </button>
            )}
            <input
              ref={(el) => {
                if (el) inputRefs.current.set(block.id, el)
                else inputRefs.current.delete(block.id)
              }}
              className="cal-goal-input"
              value={block.text}
              onChange={(event) => patch(block.id, { text: event.target.value })}
              onKeyDown={(event) => handleKeyDown(event, block.id)}
              onFocus={() => {
                setFocusId(block.id)
                setFormat(block.type)
              }}
              placeholder={block.type === 'check' ? '写一条目标…' : '写一行标签…'}
              aria-label="行内容"
            />
            <button
              type="button"
              className={`cal-goal-type-chip is-${block.type}`}
              title={block.type === 'check' ? '切换为标签' : '切换为项'}
              aria-label={block.type === 'check' ? '这一行是项，点击切换为标签' : '这一行是标签，点击切换为项'}
              onClick={() => toggleLineType(block.id)}
            >
              {block.type === 'check' ? '项' : '标签'}
            </button>
            <button
              type="button"
              className="cal-icon-btn is-muted"
              aria-label="删除这一行"
              onClick={() => removeLine(block.id)}
            >
              <X size={13} strokeWidth={2} />
            </button>
          </div>
        ))}
      </div>

      {error && <p className="cal-edit-error">{error}</p>}

      <div className="cal-edit-actions">
        <button type="button" className="cal-btn-ghost" onClick={onCancel}>
          取消
        </button>
        <button
          type="button"
          className="cal-btn-primary"
          disabled={saving}
          onClick={() => void handleSave()}
        >
          <Check size={13} strokeWidth={2.2} /> {saving ? '保存中…' : isCreate ? '创建清单' : '保存'}
        </button>
      </div>
    </article>
  )
}
