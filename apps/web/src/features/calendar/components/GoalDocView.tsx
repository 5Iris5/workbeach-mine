import type { AnnualGoalBlock } from '@workbeach/shared'
import { Check } from 'lucide-react'
import '../calendar.css'

interface GoalDocViewProps {
  blocks: AnnualGoalBlock[]
  /** 传入时勾选框可点击切换；不传则纯只读 */
  onToggle?: (id: string) => void
}

/** 年度清单展示态：与编辑区写入的内容一一对应，所见即所得 */
export function GoalDocView({ blocks, onToggle }: GoalDocViewProps) {
  return (
    <div className="cal-goal-doc">
      {blocks.map((block) =>
        block.type === 'check' ? (
          <div key={block.id} className="cal-goal-block is-check">
            {onToggle ? (
              <button
                type="button"
                className={`cal-checkbox${block.checked ? ' is-checked' : ''}`}
                aria-label={block.checked ? `取消勾选${block.text}` : `勾选${block.text}`}
                aria-pressed={Boolean(block.checked)}
                onClick={() => onToggle(block.id)}
              >
                {block.checked && <Check size={12} strokeWidth={2.5} />}
              </button>
            ) : (
              <span className={`cal-checkbox is-static${block.checked ? ' is-checked' : ''}`}>
                {block.checked && <Check size={12} strokeWidth={2.5} />}
              </span>
            )}
            <span className={`cal-goal-text${block.checked ? ' is-checked' : ''}`}>
              {block.text}
            </span>
          </div>
        ) : (
          <p key={block.id} className="cal-goal-block is-text">
            {block.text}
          </p>
        ),
      )}
    </div>
  )
}
