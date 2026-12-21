import type { PendingAction } from './command'
import type { DailySummary } from './review'
import type { ToolName, ToolRiskLevel } from '../tools/registry'

export type ChatRole = 'user' | 'assistant'

export type ChatEntityType =
  | 'task'
  | 'schedule'
  | 'note'
  | 'mood'
  | 'habit-check-in'
  | 'automation'

/** 结构化回执卡：一次说多件事时拆成多条 */
export interface ChatAction {
  id: string
  type: ToolName
  label: string
  detail?: string
  entityType?: ChatEntityType
  entityId?: string
  /** 「去查看」跳转目标 */
  targetPath?: string
  undoable?: boolean
  /** 「撤销」所需信息，由执行层提供 */
  undo?: {
    entityType: ChatEntityType
    entityId: string
    method: 'DELETE' | 'PATCH'
    path: string
    body?: Record<string, unknown>
  }
}

export interface ChatClarificationOption {
  id: string
  label: string
  /** 回填到下一条确认消息的候选参数 */
  value: string
}

export interface ChatClarification {
  reason: string
  question: string
  options: ChatClarificationOption[]
  pendingActionId?: string
}

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: string
  userId: string
  sessionId?: string
  riskLevel?: ToolRiskLevel
  actions?: ChatAction[]
  clarification?: ChatClarification
  /** 日报预览卡（阶段 1 为预览 + 模拟发送，不接微信通道） */
  dailySummary?: DailySummary
  /** 是否为「推送日报」触发，用于展示模拟发送按钮 */
  pushPreview?: boolean
  pendingActionId?: string
}

export interface ChatSession {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  userId: string
}

export interface ChatSendRequest {
  sessionId?: string
  content: string
}

export interface ChatTurnResponse {
  session: ChatSession
  userMessage: ChatMessage
  assistantMessage: ChatMessage
  pendingAction?: PendingAction
}
