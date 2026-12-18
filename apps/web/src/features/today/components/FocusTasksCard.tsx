import { useState } from 'react'
import { ArrowUpRight, Check, Eye, EyeOff, X } from 'lucide-react'
import type { Task, TaskCategory } from '@workbeach/shared'
import {
  useCreateTask,
  useDeleteTask,
  useTasks,
  useUpdateTaskStatus,
} from '../../tasks/hooks/useTasks'

interface FocusTasksCardProps {
  today: string
  hidden: boolean
  onToggleHidden: () => void
}

type FocusCategory = TaskCategory

const TABS: { label: string; value: FocusCategory | 'all' }[] = [
  { label: '全部', value: 'all' },
  { label: '学习', value: 'study' },
  { label: '工作', value: 'work' },
]

export function FocusTasksCard({
  today,
  hidden,
  onToggleHidden,
}: FocusTasksCardProps) {
  const [activeTab, setActiveTab] = useState<FocusCategory | 'all'>('all')
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')
  const [addCategory, setAddCategory] = useState<FocusCategory>('study')

  // 今日重点任务只取日任务；周/月任务在学习页按周期展示，不进这里
  const tasksQuery = useTasks({
    focusDate: today,
    cycle: 'day',
    categories: activeTab === 'all' ? ['study', 'work'] : [activeTab],
  })
  const createTask = useCreateTask()
  const updateStatus = useUpdateTaskStatus()
  const deleteTask = useDeleteTask()
  const tasks = tasksQuery.data ?? []

  async function handleAdd() {
    const title = draft.trim()
    if (!title) return
    await createTask.mutateAsync({
      title,
      category: activeTab === 'all' ? addCategory : activeTab,
      cycle: 'day',
      focusDate: today,
    })
    setDraft('')
    setAdding(false)
  }

  function toggleTask(task: Task) {
    updateStatus.mutate({
      id: task.id,
      status: task.status === 'done' ? 'todo' : 'done',
    })
  }

  return (
    <section className={`panel focus-panel${hidden ? ' panel-hidden' : ''}`}>
      <header className="panel-head">
        <h2 className="panel-title">今日重点任务</h2>
        <button
          type="button"
          className="icon-btn"
          aria-label={hidden ? '显示今日重点任务' : '隐藏今日重点任务'}
          onClick={onToggleHidden}
        >
          {hidden ? <Eye size={15} /> : <EyeOff size={15} />}
        </button>
      </header>

      {!hidden && (
        <>
          <div className="task-toolbar">
            <div className="tab-row">
              {TABS.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  className={`tab${activeTab === tab.value ? ' active' : ''}`}
                  onClick={() => setActiveTab(tab.value)}
                >
                  {tab.label}
                </button>
              ))}
            </div>
            <button
              type="button"
              className="text-action"
              onClick={() => setAdding(true)}
            >
              + 添加
            </button>
          </div>

          {tasks.length === 0 && !adding ? (
            <div className="empty-state">
              <span>今天，先从一件小事开始。</span>
              <button
                type="button"
                className="text-action"
                onClick={() => setAdding(true)}
              >
                写下第一件事 <ArrowUpRight size={12} />
              </button>
            </div>
          ) : (
            <ul className="task-list">
              {tasks.map((task) => (
                <li key={task.id} className={`task-item${task.status === 'done' ? ' done' : ''}`}>
                  <button
                    type="button"
                    className={`task-check${task.status === 'done' ? ' checked' : ''}`}
                    aria-label={task.status === 'done' ? '标记为待办' : '标记为完成'}
                    onClick={() => toggleTask(task)}
                  >
                    {task.status === 'done' && <Check size={12} strokeWidth={2.5} />}
                  </button>
                  <span className="task-title">{task.title}</span>
                  <span className="task-category">{task.category}</span>
                  <button
                    type="button"
                    className="task-delete"
                    aria-label={`删除任务 ${task.title}`}
                    onClick={() => deleteTask.mutate(task.id)}
                  >
                    <X size={14} strokeWidth={2} />
                  </button>
                </li>
              ))}
            </ul>
          )}

          {adding && (
            <div className="inline-add">
              {activeTab === 'all' && (
                <select
                  className="inline-select"
                  aria-label="任务分类"
                  value={addCategory}
                  onChange={(event) =>
                    setAddCategory(event.target.value as FocusCategory)
                  }
                >
                  <option value="study">学习</option>
                  <option value="work">工作</option>
                </select>
              )}
              <input
                autoFocus
                className="inline-input"
                value={draft}
                placeholder="写下这一件事…"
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
          )}
        </>
      )}
    </section>
  )
}
