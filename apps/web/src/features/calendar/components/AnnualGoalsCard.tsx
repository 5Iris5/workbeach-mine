import { useState } from 'react'
import type { AnnualGoal } from '@workbeach/shared'
import { Pencil } from 'lucide-react'
import { useCreateAnnualGoal, useUpdateAnnualGoal } from '../hooks'
import { countGoalChecks } from '../logic'
import { GoalDocEditor, type GoalDocSavePayload } from './GoalDocEditor'
import { GoalDocView } from './GoalDocView'
import '../calendar.css'

interface AnnualGoalsCardProps {
  year: number
  doc: AnnualGoal | null
}

export function AnnualGoalsCard({ year, doc }: AnnualGoalsCardProps) {
  const createDoc = useCreateAnnualGoal()
  const updateDoc = useUpdateAnnualGoal()
  const [editing, setEditing] = useState(false)

  const blocks = doc?.blocks ?? []
  const checks = countGoalChecks(blocks)

  async function handleSave({ blocks: nextBlocks }: GoalDocSavePayload) {
    if (doc) await updateDoc.mutateAsync({ id: doc.id, input: { blocks: nextBlocks } })
    else await createDoc.mutateAsync({ year, blocks: nextBlocks })
  }

  function toggle(id: string) {
    if (!doc) return
    const next = blocks.map((block) =>
      block.id === id ? { ...block, checked: !block.checked } : block,
    )
    updateDoc.mutate({ id: doc.id, input: { blocks: next } })
  }

  // 编辑态：编辑器整张卡片覆盖展示态，不在卡片内嵌面板（参考灵感页编辑卡片）
  if (editing) {
    return (
      <GoalDocEditor
        mode="edit"
        year={year}
        blocks={blocks}
        onCancel={() => setEditing(false)}
        onSave={handleSave}
      />
    )
  }

  return (
    <section className="cal-panel cal-side-panel">
      <header className="cal-card-head">
        <h2 className="cal-panel-title">
          {year} 年度目标清单
          {checks.total > 0 && (
            <small className="cal-count">{checks.done} / {checks.total}</small>
          )}
        </h2>
        <button
          type="button"
          className="cal-icon-btn"
          aria-label="编辑年度清单"
          title="编辑年度清单"
          onClick={() => setEditing(true)}
        >
          <Pencil size={14} strokeWidth={1.8} />
        </button>
      </header>

      {blocks.length === 0 ? (
        <p className="cal-muted-line">写下这一年想完成的事，不限领域。</p>
      ) : (
        <GoalDocView blocks={blocks} onToggle={toggle} />
      )}
    </section>
  )
}
