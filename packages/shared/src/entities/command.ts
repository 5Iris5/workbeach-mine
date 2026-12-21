import type { ToolName } from '../tools/registry'

export type CommandTriggerType = 'immediate' | 'once' | 'recurring'
export type CommandStatus = 'pending' | 'running' | 'done' | 'failed' | 'canceled'
export type CommandSource = 'chat' | 'automation' | 'mcp'

export interface CommandTrigger {
  type: CommandTriggerType
  /** trigger=once 时的计划执行时刻（ISO） */
  runAt?: string
  /** trigger=recurring 时的 cron 表达式（由 CowAgent 调度） */
  cron?: string
}

/** 聊天即时操作、一次性定时、周期自动化的统一表达，仅 trigger 不同 */
export interface Command {
  id: string
  type: ToolName
  payload: Record<string, unknown>
  trigger: CommandTrigger
  userId: string
  status: CommandStatus
  /** 防重放；由服务端按 userId + 语义指纹生成 */
  idempotencyKey: string
  source: CommandSource
  createdAt: string
  updatedAt: string
}

export type PendingActionStatus = 'pending' | 'confirmed' | 'expired' | 'canceled'

/** L2/L3 高风险操作的确认闸门：落库保存，只有显式确认且 actionHash 匹配才执行 */
export interface PendingAction {
  id: string
  actionHash: string
  userId: string
  status: PendingActionStatus
  command: Command
  /** 「原值 → 新值」差异预览 */
  preview: string
  expiresAt: string
  createdAt: string
}
