import { MessageSquarePlus } from 'lucide-react'
import type { ChatSession } from '@workbeach/shared'
import { formatDate } from '../../../lib/date'

interface SessionListProps {
  sessions: ChatSession[]
  activeId?: string
  onSelect: (id: string) => void
  onCreate: () => void
  creating: boolean
}

export function SessionList({
  sessions,
  activeId,
  onSelect,
  onCreate,
  creating,
}: SessionListProps) {
  return (
    <section className="chat-panel chat-sessions">
      <header className="chat-panel-head">
        <h2 className="chat-panel-title">会话</h2>
        <button
          type="button"
          className="chat-icon-btn"
          onClick={onCreate}
          disabled={creating}
          aria-label="新建对话"
          title="新建对话"
        >
          <MessageSquarePlus size={16} strokeWidth={1.8} />
        </button>
      </header>
      <div className="chat-session-list">
        {sessions.length === 0 ? (
          <p className="chat-session-empty">还没有对话，直接发一条消息即可开始。</p>
        ) : (
          sessions.map((session) => (
            <button
              type="button"
              key={session.id}
              className={`chat-session-item${session.id === activeId ? ' is-active' : ''}`}
              onClick={() => onSelect(session.id)}
            >
              <span className="chat-session-title">{session.title}</span>
              <span className="chat-session-date">{formatDate(new Date(session.updatedAt))}</span>
            </button>
          ))
        )}
      </div>
    </section>
  )
}
