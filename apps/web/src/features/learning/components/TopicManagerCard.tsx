import { useState } from 'react'
import { Plus, X } from 'lucide-react'
import {
  useCreateFocusTopic,
  useDeleteFocusTopic,
  useFocusTopics,
} from '../../focus/hooks/useFocusSessions'

interface TopicManagerCardProps {
  readOnly: boolean
}

export function TopicManagerCard({ readOnly }: TopicManagerCardProps) {
  const topicsQuery = useFocusTopics()
  const createTopic = useCreateFocusTopic()
  const deleteTopic = useDeleteFocusTopic()
  const [adding, setAdding] = useState(false)
  const [draft, setDraft] = useState('')

  const topics = topicsQuery.data ?? []

  async function handleAdd() {
    const name = draft.trim()
    if (!name) return
    await createTopic.mutateAsync({ name })
    setDraft('')
    setAdding(false)
  }

  return (
    <section className="panel topic-card">
      <header className="panel-head">
        <h2 className="panel-title">学习标签</h2>
        {!readOnly && (
          <button type="button" className="text-action" onClick={() => setAdding(true)}>
            <Plus size={13} strokeWidth={2} />
            新增
          </button>
        )}
      </header>
      <div className="topic-chips">
        {topics.map((topic) => (
          <span key={topic.id} className="topic-chip">
            {topic.name}
            {!readOnly && !topic.builtIn && (
              <button
                type="button"
                className="topic-toggle"
                aria-label={`删除${topic.name}`}
                title="删除后，该主题的专注记录将归入「其他」"
                onClick={() => deleteTopic.mutate(topic.id)}
              >
                <X size={12} strokeWidth={2} />
              </button>
            )}
          </span>
        ))}
      </div>
      {adding && (
        <div className="inline-add">
          <input
            autoFocus
            className="inline-input"
            value={draft}
            placeholder="新主题名称"
            onChange={(event) => setDraft(event.target.value)}
            onKeyDown={(event) => {
              if (event.key === 'Enter') void handleAdd()
              if (event.key === 'Escape') setAdding(false)
            }}
          />
          <button type="button" className="pill-btn" onClick={() => void handleAdd()}>保存</button>
          <button type="button" className="text-action" onClick={() => setAdding(false)}>取消</button>
        </div>
      )}
      {readOnly && <p className="topic-readonly-hint">历史视图下主题仅可查看</p>}
    </section>
  )
}
