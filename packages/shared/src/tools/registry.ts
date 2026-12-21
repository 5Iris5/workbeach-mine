/** 工具白名单与风险分级：/api/chat 与 MCP Server 共用同一份定义，作为前后端唯一契约 */

export type ToolRiskLevel = 'L0' | 'L1' | 'L2' | 'L3'

/** L3 从 chatBlocked 层面不出现在 /chat 与 MCP 的工具列表中 */
export type ToolCategory = 'read' | 'safeWrite' | 'confirmWrite' | 'chatBlocked'

export type ToolName =
  | 'create_task'
  | 'done_task'
  | 'create_schedule'
  | 'done_schedule'
  | 'reschedule_schedule'
  | 'create_note'
  | 'upsert_mood'
  | 'reschedule_task'
  | 'check_in_habit'
  | 'query_summary'
  | 'get_daily_summary'
  | 'create_automation'
  | 'list_automations'
  | 'delete_entity'

export interface JsonSchemaProperty {
  type: 'string' | 'number' | 'boolean' | 'array' | 'object'
  description?: string
  enum?: string[]
  items?: { type: 'string' | 'number' | 'boolean' | 'object' }
}

export interface ToolInputSchema {
  type: 'object'
  properties: Record<string, JsonSchemaProperty>
  required?: string[]
  additionalProperties: false
}

export interface ToolDefinition {
  name: ToolName
  description: string
  inputSchema: ToolInputSchema
  riskLevel: ToolRiskLevel
  category: ToolCategory
  examples?: string[]
}

export const TOOL_REGISTRY: readonly ToolDefinition[] = [
  {
    name: 'create_task',
    description: '新增一条学习或工作任务（即时写入 Task）',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '任务标题' },
        category: { type: 'string', enum: ['study', 'work'], description: '任务分类，默认 study' },
        cycle: { type: 'string', enum: ['day', 'week', 'month'], description: '任务周期，默认 day' },
        focusDate: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
      },
      required: ['title'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['加个工作任务：明天交周报', '明天加个学习任务：阅读 20 页'],
  },
  {
    name: 'done_task',
    description: '勾选完成一条已存在的任务；目标不唯一时先反问',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: '精确匹配的任务 id' },
        title: { type: 'string', description: '任务标题关键词，用于模糊定位' },
      },
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['把写方案勾了', '完成阅读 20 页专业书'],
  },
  {
    name: 'create_schedule',
    description: '新增一条日程（写入 Schedule，与今日安排同源）',
    inputSchema: {
      type: 'object',
      properties: {
        title: { type: 'string', description: '日程标题' },
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
        startTime: { type: 'string', description: 'HH:mm' },
        category: { type: 'string', enum: ['study', 'work', 'health', 'life'] },
      },
      required: ['title'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['下午三点约了牙医', '明天上午 10 点开会', '加个日程：跑步'],
  },
  {
    name: 'done_schedule',
    description: '勾选完成一条或多条已有日程（与 Today 今日安排同源）；目标不唯一时先反问',
    inputSchema: {
      type: 'object',
      properties: {
        scheduleId: { type: 'string', description: '精确匹配的日程 id' },
        title: { type: 'string', description: '日程标题关键词，用于模糊定位' },
      },
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['把今日安排第一项勾了', '完成了安排的跑步、散步'],
  },
  {
    name: 'reschedule_schedule',
    description: '修改已有日程的日期（覆盖历史，展示「原值 → 新值」并等待显式确认）',
    inputSchema: {
      type: 'object',
      properties: {
        scheduleId: { type: 'string', description: '精确匹配的日程 id' },
        date: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['scheduleId', 'date'],
      additionalProperties: false,
    },
    riskLevel: 'L2',
    category: 'confirmWrite',
    examples: ['把今日安排的跑步改到明天'],
  },
  {
    name: 'create_note',
    description: '记一条灵感（写入 Note，与 Today Quick Note / 灵感页同源）',
    inputSchema: {
      type: 'object',
      properties: {
        content: { type: 'string', description: '灵感正文' },
        title: { type: 'string', description: '可选标题' },
        tags: { type: 'array', items: { type: 'string' }, description: '可选标签' },
      },
      required: ['content'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['记个灵感：把周末留给散步', '记一下：想做一本手账'],
  },
  {
    name: 'upsert_mood',
    description: '记录指定日期的心情（四态 Pastel）；覆盖当天已有心情时由风险闸门升级为 L2 确认',
    inputSchema: {
      type: 'object',
      properties: {
        mood: { type: 'string', enum: ['worried', 'frown', 'meh', 'laugh'] },
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
      },
      required: ['mood'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['今天有点累', '今天很开心'],
  },
  {
    name: 'reschedule_task',
    description: '修改已有任务的日期（覆盖历史，展示「原值 → 新值」并等待显式确认）',
    inputSchema: {
      type: 'object',
      properties: {
        taskId: { type: 'string', description: '精确匹配的任务 id' },
        focusDate: { type: 'string', description: 'YYYY-MM-DD' },
      },
      required: ['taskId', 'focusDate'],
      additionalProperties: false,
    },
    riskLevel: 'L2',
    category: 'confirmWrite',
    examples: ['把交周报改到明天', '把阅读任务挪到 12 月 25 日'],
  },
  {
    name: 'check_in_habit',
    description: '记录一项健康习惯打卡（喝水、早睡、早起、称重等）',
    inputSchema: {
      type: 'object',
      properties: {
        habitId: { type: 'string', description: '固定习惯 id，如 health-water / health-sleep' },
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
        waterMl: { type: 'number', description: '喝水量（毫升）' },
        checkedInAt: { type: 'string', description: '打卡时间 HH:mm 或 ISO' },
        weightKg: { type: 'number', description: '体重（kg）' },
      },
      required: ['habitId'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['喝水 800 毫升', '早睡 23:20'],
  },
  {
    name: 'query_summary',
    description: '只读查询任务、日程、专注、习惯或灵感统计；绝不写库',
    inputSchema: {
      type: 'object',
      properties: {
        scope: {
          type: 'string',
          enum: ['tasks', 'schedules', 'focus', 'habits', 'notes', 'all'],
          description: '查询范围，默认 all',
        },
        period: { type: 'string', enum: ['day', 'week', 'month'], description: '统计周期，默认 day' },
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
      },
      additionalProperties: false,
    },
    riskLevel: 'L0',
    category: 'read',
    examples: ['今天做了什么？', '这周专注了多久？', '今天还剩几件事？'],
  },
  {
    name: 'get_daily_summary',
    description: '只读获取当日结构化小结（与日历页当日回顾同源），供 CowAgent 定时推送',
    inputSchema: {
      type: 'object',
      properties: {
        date: { type: 'string', description: 'YYYY-MM-DD，默认今天' },
      },
      additionalProperties: false,
    },
    riskLevel: 'L0',
    category: 'read',
    examples: ['推送今日小结', '看看今天的日报'],
  },
  {
    name: 'create_automation',
    description: '创建一条自动化任务定义（CowAgent 负责定时触发）',
    inputSchema: {
      type: 'object',
      properties: {
        name: { type: 'string', description: '自动化名称' },
        schedule: { type: 'string', description: '人类可读的触发描述，如「每天 21:30」' },
        handler: { type: 'string', enum: ['command', 'workflow', 'fetch_and_store'] },
        commandType: { type: 'string', description: 'handler=command 时对应的工具名' },
      },
      required: ['name', 'schedule'],
      additionalProperties: false,
    },
    riskLevel: 'L1',
    category: 'safeWrite',
    examples: ['每天 21:30 把今天推到微信', '每周一自动建 3 个学习任务'],
  },
  {
    name: 'list_automations',
    description: '只读列出已定义的自动化任务',
    inputSchema: {
      type: 'object',
      properties: {},
      additionalProperties: false,
    },
    riskLevel: 'L0',
    category: 'read',
    examples: ['我有哪些自动化任务？'],
  },
  {
    name: 'delete_entity',
    description: '删除类操作不对聊天开放；仅保留定义以标明 chatBlocked 边界',
    inputSchema: {
      type: 'object',
      properties: {
        entityType: { type: 'string' },
        entityId: { type: 'string' },
      },
      required: ['entityType', 'entityId'],
      additionalProperties: false,
    },
    riskLevel: 'L3',
    category: 'chatBlocked',
  },
] as const

/** 供 /api/chat 与 MCP tools/list 暴露的白名单（排除 chatBlocked） */
export function listChatTools(): ToolDefinition[] {
  return TOOL_REGISTRY.filter((tool) => tool.category !== 'chatBlocked')
}

export function getToolDefinition(name: ToolName): ToolDefinition | undefined {
  return TOOL_REGISTRY.find((tool) => tool.name === name)
}
