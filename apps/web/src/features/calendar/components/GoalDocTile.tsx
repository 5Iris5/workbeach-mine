import { useState } from 'react'
import { Check, Pencil, Trash2, X } from 'lucide-react'
import type { AnnualGoal } from '@workbeach/shared'
import { countGoalChecks } from '../logic'
import { GoalDocEditor, type GoalDocSavePayload } from './GoalDocEditor'
import { GoalDocView } from './GoalDocView'

interface GoalDocTileProps {
  doc: AnnualGoal
  /** 今年之前的清单仅回看，不提供编辑/删除入口 */
  readOnly?: boolean
  onSave: (payload: GoalDocSavePayload) => Promise<void>
  onDelete: () => Promise<void>
}

/** 年度清单归档卡片：展示态 + 编辑态直接覆盖卡片 + 删除确认（参考灵感卡片） */
export function GoalDocTile({ doc, readOnly = false, onSave, onDelete }: GoalDocTileProps) {
  const [editing, setEditing] = useState(false)
  const [confirming, setConfirming] = useState(false)
  const checks = countGoalChecks(doc.blocks)

  if (editing && !readOnly) {
    return (
      <GoalDocEditor
        mode="edit"
        year={doc.year}
        blocks={doc.blocks}
        onCancel={() => setEditing(false)}
        onSave={onSave}
      />
    )
  }

  return (
    <article className="cal-panel cal-side-panel cal-goal-tile">
      <header className="cal-card-head">
        <h2 className="cal-panel-title">
          {doc.year} 年度目标清单
          {checks.total > 0 && (
            <small className="cal-count">{checks.done} / {checks.total}</small>
          )}
        </h2>
        {readOnly ? (
          <span className="cal-goal-tile-readonly">仅回看</span>
        ) : (
          <div className="cal-goal-tile-tools">
            <button
              type="button"
              className="cal-icon-btn"
              aria-label={`编辑 ${doc.year} 年度清单`}
              title={`编辑 ${doc.year} 年度清单`}
              onClick={() => {
                setConfirming(false)
                setEditing(true)
              }}
            >
              <Pencil size={14} strokeWidth={1.8} />
            </button>
            <button
              type="button"
              className="cal-icon-btn is-danger"
              aria-label={`删除 ${doc.year} 年度清单`}
              title={`删除 ${doc.year} 年度清单`}
              onClick={() => setConfirming(true)}
            >
              <Trash2 size={14} strokeWidth={1.8} />
            </button>
          </div>
        )}
      </header>

      <GoalDocView blocks={doc.blocks} />

      {confirming && !readOnly && (
        <div className="cal-goal-tile-confirm">
          <span>删除 {doc.year} 年度清单？</span>
          <button
            type="button"
            className="cal-goal-confirm-yes"
            aria-label="确认删除"
            onClick={() => void onDelete()}
          >
            <Check size={13} strokeWidth={2.2} />
          </button>
          <button
            type="button"
            className="cal-icon-btn"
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
