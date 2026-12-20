import { useState } from 'react'
import { Check, ChevronLeft, ChevronRight, Plus, X } from 'lucide-react'
import type { Task, TaskCategory, TaskCycle } from '@workbeach/shared'
import { periodRange, shiftDate } from '../../../lib/date'
import {
  useCreateTask,
  useDeleteTask,
  useTasks,
  useUpdateTaskStatus,
} from '../../tasks/hooks/useTasks'

interface CycleTaskCardProps {
  date: string
  readOnly: boolean
}

const CYCLES: { value: TaskCycle; label: string }[] = [
  { value: 'day', label: '日' },
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
]

const CATEGORIES: { value: TaskCategory; label: string }[] = [
  { value: 'study', label: '学习' },
  { value: 'work', label: '工作' },
]

function CycleSection({
  cycle,
  category,
  anchor,
  readOnly,
}: {
  cycle: TaskCycle
  category: TaskCategory
  anchor: string
  readOnly: boolean
}) {
  const [offset, setOffset] = useState(0)
  const shiftedAnchor = shiftCycleAnchor(anchor, cycle, offset)
  const range = periodRange(shiftedAnchor, cycle)

  const query = useTasks({
    categories: [category],
    cycle,
    from: range.from,
    to: range.to,
  })
  const createTask = useCreateTask()
  const updateStatus = useUpdateTaskStatus()
  const deleteTask = useDeleteTask()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  const tasks = query.data ?? []
  const done = tasks.filter((task) => task.status === 'done').length
  const label = CYCLES.find((item) => item.value === cycle)!.label
  const rangeLabel = cycle === 'day' ? shiftedAnchor : `${range.from} ~ ${range.to}`

  async function handleAdd() {
    const title = draft.trim()
    if (!title) return
    await createTask.mutateAsync({
      title,
      category,
      cycle,
      focusDate: shiftedAnchor,
    })
    setDraft('')
    setAdding(false)
  }

  function toggle(task: Task) {
    updateStatus.mutate({
      id: task.id,
      status: task.status === 'done' ? 'todo' : 'done',
    })
  }

  return (
    <div className={`cycle-section cycle-${cycle}`}>
      <div className="cycle-section-head">
        <div>
          <span className="cycle-label">{label}任务</span>
          <span className="cycle-count">{done}/{tasks.length}</span>
        </div>
        {cycle !== 'day' && (
          <div className="cycle-pager">
            <button
              type="button"
              aria-label={`上一${label}`}
              onClick={() => setOffset((value) => value - 1)}
            >
              <ChevronLeft size={14} />
            </button>
            <span>{rangeLabel}</span>
            <button
              type="button"
              aria-label={`下一${label}`}
              onClick={() => setOffset((value) => value + 1)}
            >
              <ChevronRight size={14} />
            </button>
            {offset !== 0 && (
              <button type="button" className="text-action" onClick={() => setOffset(0)}>
                回到本{label}
              </button>
            )}
          </div>
        )}
      </div>

      {cycle === 'day' && <div className="cycle-range">{rangeLabel}</div>}

      <ul className="task-list">
        {tasks.map((task) => (
          <li key={task.id} className={`task-item${task.status === 'done' ? ' done' : ''}`}>
            <button
              type="button"
              className={`task-check${task.status === 'done' ? ' checked' : ''}`}
              disabled={readOnly}
              aria-label={task.status === 'done' ? '标记为待办' : '标记为完成'}
              onClick={() => toggle(task)}
            >
              {task.status === 'done' && <Check size={12} strokeWidth={2.5} />}
            </button>
            <span className="task-title">{task.title}</span>
            {!readOnly && (
              <button
                type="button"
                className="task-delete"
                aria-label={`删除任务 ${task.title}`}
                onClick={() => deleteTask.mutate(task.id)}
              >
                <X size={14} strokeWidth={2} />
              </button>
            )}
          </li>
        ))}
      </ul>

      {!readOnly &&
        (adding ? (
          <div className="inline-add">
            <input
              autoFocus
              className="inline-input"
              value={draft}
              placeholder="添加这一周期的任务…"
              onChange={(event) => setDraft(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') void handleAdd()
                if (event.key === 'Escape') setAdding(false)
              }}
            />
            <button type="button" className="pill-btn" onClick={() => void handleAdd()}>
              保存
            </button>
            <button type="button" className="text-action" onClick={() => setAdding(false)}>
              取消
            </button>
          </div>
        ) : (
          <button type="button" className="text-action cycle-add" onClick={() => setAdding(true)}>
            <Plus size={13} strokeWidth={2} />
            添加任务
          </button>
        ))}
    </div>
  )
}

/** 按周期翻页：日±1天、周±7天、月±1个月（用锚点日平移近似，范围仍按整周期算） */
function shiftCycleAnchor(anchor: string, cycle: TaskCycle, offset: number): string {
  if (cycle === 'day') return shiftDate(anchor, offset)
  if (cycle === 'week') return shiftDate(anchor, offset * 7)
  const [year, month, day] = anchor.split('-').map(Number)
  const target = new Date(year, month - 1 + offset, day)
  // 避免 1/31 平移到短月溢出到下个月
  const lastDay = new Date(target.getFullYear(), target.getMonth() + 1, 0).getDate()
  target.setDate(Math.min(day, lastDay))
  return `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-${String(target.getDate()).padStart(2, '0')}`
}

export function CycleTaskCard({ date, readOnly }: CycleTaskCardProps) {
  const [category, setCategory] = useState<TaskCategory>('study')

  return (
    <section className="panel cycle-card">
      <div className="cycle-switch" role="tablist" aria-label="任务分类">
        {CATEGORIES.map((group) => (
          <button
            key={group.value}
            type="button"
            role="tab"
            aria-selected={category === group.value}
            className={`cycle-switch-btn${category === group.value ? ' active' : ''}`}
            onClick={() => setCategory(group.value)}
          >
            {group.label}
          </button>
        ))}
      </div>
      <div className="cycle-grid">
        {CYCLES.map((item) => (
          <CycleSection
            key={item.value}
            cycle={item.value}
            category={category}
            anchor={date}
            readOnly={readOnly}
          />
        ))}
      </div>
    </section>
  )
}
