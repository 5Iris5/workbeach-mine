import { useEffect, useMemo, useRef, useState } from 'react'
import { Send } from 'lucide-react'
import type { ChatAction } from '@workbeach/shared'
import {
  useCancelPendingAction,
  useChatMessages,
  useChatSessions,
  useCreateChatSession,
  useSendChatMessage,
  useUndoChatAction,
} from './hooks'
import { SessionList } from './components/SessionList'
import { MessageBubble } from './components/MessageBubble'
import './chat.css'

const QUICK_CHIPS = [
  { label: '今天做了什么', prompt: '今天做了什么？' },
  { label: '这周专注了多久', prompt: '这周专注了多久？' },
  { label: '加个工作任务', prompt: '加个工作任务：明天交周报' },
  { label: '记个灵感', prompt: '记个灵感：把周末留给散步' },
  { label: '推送今日小结', prompt: '推送今日小结到微信' },
]

export function ChatPage() {
  const sessionsQuery = useChatSessions()
  const sessions = useMemo(() => sessionsQuery.data ?? [], [sessionsQuery.data])
  const [activeSessionId, setActiveSessionId] = useState<string | undefined>()
  const [input, setInput] = useState('')
  const [error, setError] = useState('')
  const bottomRef = useRef<HTMLDivElement>(null)

  const messagesQuery = useChatMessages(activeSessionId)
  const messages = messagesQuery.data ?? []
  const send = useSendChatMessage()
  const undo = useUndoChatAction()
  const createSession = useCreateChatSession()
  const cancelPending = useCancelPendingAction()
  const busy = send.isPending || undo.isPending || createSession.isPending || cancelPending.isPending

  useEffect(() => {
    if (!activeSessionId && sessions.length > 0) {
      setActiveSessionId(sessions[0].id)
    }
  }, [activeSessionId, sessions])

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [messages.length])

  async function handleSend(raw: string) {
    const content = raw.trim()
    if (!content || busy) return
    setError('')
    setInput('')
    try {
      const result = await send.mutateAsync({ content, sessionId: activeSessionId })
      setActiveSessionId(result.session.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '发送失败，请重试')
      setInput(content)
    }
  }

  async function handleUndo(actionUndo: NonNullable<ChatAction['undo']>) {
    setError('')
    try {
      await undo.mutateAsync(actionUndo)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '撤销失败，请重试')
    }
  }

  async function handleCancelPending(id: string) {
    setError('')
    try {
      await cancelPending.mutateAsync(id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '取消失败，请重试')
    }
  }

  async function handleCreateSession() {
    setError('')
    try {
      const created = await createSession.mutateAsync()
      setActiveSessionId(created.id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '新建对话失败')
    }
  }

  return (
    <div className="chat-page">
      <header className="chat-header">
        <div>
          <p className="chat-eyebrow">TODAY</p>
          <h1 className="chat-title">聊天</h1>
          <p className="chat-subtitle">
            一问一答查数据，一句话新增与勾选任务、日程、灵感与打卡；删除和覆盖历史会先反问。
          </p>
        </div>
      </header>

      {error && <p className="chat-error">{error}</p>}

      <div className="chat-layout">
        <section className="chat-panel chat-main">
          <div className="chat-stream">
            {messagesQuery.isLoading ? (
              <p className="chat-empty">加载中…</p>
            ) : messages.length === 0 ? (
              <div className="chat-empty">
                <p>想查点什么，或者让我帮你记一件事？</p>
                <p className="chat-empty-hint">
                  试试「今天做了什么」「加个工作任务：明天交周报」「把写方案勾了」「删除任务」
                </p>
              </div>
            ) : (
              messages.map((message) => (
                <MessageBubble
                  key={message.id}
                  message={message}
                  onOption={(label) => void handleSend(label)}
                  onUndo={(actionUndo) => void handleUndo(actionUndo)}
                  onCancelPending={(id) => void handleCancelPending(id)}
                  busy={busy}
                />
              ))
            )}
            <div ref={bottomRef} />
          </div>

          <form
            className="chat-composer"
            onSubmit={(event) => {
              event.preventDefault()
              void handleSend(input)
            }}
          >
            <textarea
              className="chat-input"
              value={input}
              onChange={(event) => setInput(event.target.value)}
              onKeyDown={(event) => {
                if (event.key === 'Enter' && !event.shiftKey && !event.nativeEvent.isComposing) {
                  event.preventDefault()
                  void handleSend(input)
                }
              }}
              placeholder="问问今天做了什么，或说「加个工作任务：明天交周报」…"
              aria-label="输入聊天内容"
              rows={2}
            />
            <button type="submit" className="chat-send-btn" disabled={busy || !input.trim()}>
              <Send size={15} strokeWidth={2} /> 发送
            </button>
          </form>
          <p className="chat-composer-hint">Enter 发送 · Shift + Enter 换行 · 阶段 1 为规则式伪 AI，数据真实写入本地</p>
        </section>

        <aside className="chat-rail">
          <SessionList
            sessions={sessions}
            activeId={activeSessionId}
            onSelect={(id) => {
              setActiveSessionId(id)
              setError('')
            }}
            onCreate={() => void handleCreateSession()}
            creating={createSession.isPending}
          />

          <section className="chat-panel chat-quick">
            <header className="chat-panel-head">
              <h2 className="chat-panel-title">快捷指令</h2>
            </header>
            <div className="chat-quick-chips">
              {QUICK_CHIPS.map((chip) => (
                <button
                  type="button"
                  key={chip.label}
                  className="chat-quick-chip"
                  onClick={() => void handleSend(chip.prompt)}
                  disabled={busy}
                >
                  {chip.label}
                </button>
              ))}
            </div>
          </section>

          <section className="chat-panel chat-boundary">
            <header className="chat-panel-head">
              <h2 className="chat-panel-title">风险分级</h2>
            </header>
            <ul className="chat-boundary-list">
              <li><b>L0</b> 只读问答：查、问、聊，绝不写库</li>
              <li><b>L1</b> 新增与勾选：执行后给「撤销 / 去查看」回执</li>
              <li><b>L2</b> 修改与覆盖：展示原值 → 新值，等确认</li>
              <li><b>L3</b> 删除与批量：不开放删除，只跳转到原页面</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  )
}
