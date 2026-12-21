import type { ToolName } from '../tools/registry'

export type AutomationStatus = 'active' | 'paused'
export type AutomationHandler = 'command' | 'workflow' | 'fetch_and_store'

export interface AutomationTrigger {
  type: 'cron' | 'once' | 'manual'
  cron?: string
  runAt?: string
}

/** 字段超集扩展：原有 name/schedule/status 不动，新增调度与可插拔 handler 配置 */
export interface AutomationTask {
  id: string
  name: string
  schedule: string
  status: AutomationStatus
  createdAt: string
  updatedAt: string
  userId: string
  trigger?: AutomationTrigger
  handler?: AutomationHandler
  /** 随 handler 变化：命令规格 / 整理步骤 / 数据源与去重规则 */
  config?: {
    commandType?: ToolName
    payload?: Record<string, unknown>
    [key: string]: unknown
  }
  lastRunAt?: string
  nextRunAt?: string
}

export type AutomationRunStatus = 'running' | 'done' | 'failed'

/** 每次自动化运行的日志，同时作为未来「记忆 = 来源审计面板」的数据来源 */
export interface AutomationRun {
  id: string
  taskId: string
  status: AutomationRunStatus
  startedAt: string
  finishedAt?: string
  summary?: string
  error?: string
  artifacts?: Record<string, unknown>[]
  userId: string
}
