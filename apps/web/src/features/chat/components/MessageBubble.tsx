import { useState } from 'react'
import { Link } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  RotateCcw,
  Send,
  ShieldAlert,
  Sparkles,
} from 'lucide-react'
import type { ChatAction, ChatMessage, DailySummary, ToolRiskLevel } from '@workbeach/shared'
import { formatDailySummaryText, MOOD_LABELS } from '../logic'

const RISK_LABELS: Record<ToolRiskLevel, string> = {
  L0: '只读问答',
  L1: '已执行',
  L2: '待确认',
  L3: '已拦截',
}

interface MessageBubbleProps {
  message: ChatMessage
  onOption: (label: string) => void
  onUndo: (undo: NonNullable<ChatAction['undo']>) => void
  onCancelPending: (id: string) => void
  busy: boolean
}

export function MessageBubble({
  message,
  onOption,
  onUndo,
  onCancelPending,
  busy,
}: MessageBubbleProps) {
  const isUser = message.role === 'user'
  const [simulatedSent, setSimulatedSent] = useState(false)
  const [expandedSummary, setExpandedSummary] = useState(false)

  if (isUser) {
    return (
      <div className="chat-row is-user">
        <div className="chat-bubble is-user">{message.content}</div>
      </div>
    )
  }

  const clarification = message.clarification
  const isConfirmPending = clarification?.reason === 'confirm-pending'
  const isDeleteBlock = clarification?.reason === 'blocked-delete'

  return (
    <div className="chat-row is-assistant">
      <div className="chat-assistant-mark" aria-hidden="true">
        <Sparkles size={14} strokeWidth={1.9} />
      </div>
      <div className="chat-assistant-body">
        {message.riskLevel && (
          <span className={`chat-risk-chip is-${message.riskLevel.toLowerCase()}`}>
            {RISK_LABELS[message.riskLevel]}
          </span>
        )}
        <div className="chat-bubble is-assistant">{message.content}</div>

        {message.dailySummary && (
          <DailySummaryCard
            summary={message.dailySummary}
            expanded={expandedSummary}
            onToggle={() => setExpandedSummary((value) => !value)}
            simulatedSent={simulatedSent}
            onSimulateSend={() => setSimulatedSent(true)}
            showPushAction={Boolean(message.pushPreview || message.content.includes('推送'))}
          />
        )}

        {message.actions && message.actions.length > 0 && (
          <div className="chat-actions">
            {message.actions.map((action) => (
              <article className="chat-action-card" key={action.id}>
                <span className="chat-action-icon" aria-hidden="true">
                  <Check size={13} strokeWidth={2.4} />
                </span>
                <div className="chat-action-content">
                  <p className="chat-action-label">{action.label}</p>
                  {action.detail && <p className="chat-action-detail">{action.detail}</p>}
                </div>
                <div className="chat-action-tools">
                  {action.undo?.entityId && (
                    <button
                      type="button"
                      className="chat-action-btn"
                      onClick={() => onUndo(action.undo!)}
                      disabled={busy}
                    >
                      <RotateCcw size={12} strokeWidth={1.9} /> 撤销
                    </button>
                  )}
                  {action.targetPath && (
                    <Link className="chat-action-btn" to={action.targetPath}>
                      去查看 <ArrowUpRight size={12} strokeWidth={1.9} />
                    </Link>
                  )}
                </div>
              </article>
            ))}
          </div>
        )}

        {clarification && !isDeleteBlock && (
          <div className="chat-clarification">
            {isConfirmPending && <ShieldAlert size={14} strokeWidth={1.9} />}
            <div className="chat-clarification-options">
              {clarification.options.map((option) => (
                <button
                  type="button"
                  key={option.id}
                  className={`chat-option-chip${isConfirmPending && option.value === 'confirm' ? ' is-primary' : ''}`}
                  onClick={() => onOption(option.label)}
                  disabled={busy}
                >
                  {option.label}
                  {isConfirmPending && option.value === 'confirm' && (
                    <Send size={12} strokeWidth={1.9} />
                  )}
                </button>
              ))}
              {isConfirmPending && message.pendingActionId && (
                <button
                  type="button"
                  className="chat-option-chip is-quiet"
                  onClick={() => onCancelPending(message.pendingActionId!)}
                  disabled={busy}
                >
                  放弃
                </button>
              )}
            </div>
          </div>
        )}

        {clarification && isDeleteBlock && (
          <div className="chat-clarification-options">
            {clarification.options.map((option) => (
              <Link className="chat-option-chip" key={option.id} to={option.value}>
                {option.label} <ArrowUpRight size={12} strokeWidth={1.9} />
              </Link>
            ))}
          </div>
        )}
      </div>
    </div>
  )
}

function DailySummaryCard({
  summary,
  expanded,
  onToggle,
  simulatedSent,
  onSimulateSend,
  showPushAction,
}: {
  summary: DailySummary
  expanded: boolean
  onToggle: () => void
  simulatedSent: boolean
  onSimulateSend: () => void
  showPushAction: boolean
}) {
  return (
    <article className="chat-summary-card">
      <header className="chat-summary-head">
        <div>
          <p className="chat-summary-eyebrow">当日小结 · 与日历页同源</p>
          <h3 className="chat-summary-title">{summary.date}</h3>
        </div>
        <button type="button" className="chat-action-btn" onClick={onToggle}>
          {expanded ? '收起明细' : '展开明细'}
        </button>
      </header>
      <ul className="chat-summary-brief">
        <li>任务 {summary.tasksDone}/{summary.tasksTotal}</li>
        <li>安排 {summary.scheduleCount} 条</li>
        <li>打卡 {summary.healthDone}/{summary.healthTotal}</li>
        <li>专注 {summary.focusMinutes}m</li>
      </ul>
      {expanded && <pre className="chat-summary-detail">{formatDailySummaryText(summary)}</pre>}
      {showPushAction && (
        <div className="chat-summary-push">
          <span>
            {simulatedSent
              ? `已模拟发送「${summary.date}」日报（阶段 1 不接微信通道）`
              : `心情：${summary.mood ? MOOD_LABELS[summary.mood] : '未记录'} · 睡眠：${summary.sleep.text}`}
          </span>
          {!simulatedSent && (
            <button type="button" className="chat-option-chip is-primary" onClick={onSimulateSend}>
              <Send size={12} strokeWidth={1.9} /> 模拟发送
            </button>
          )}
        </div>
      )}
    </article>
  )
}
