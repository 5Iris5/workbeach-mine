import {
  API_ENDPOINTS,
  HEALTH_HABITS,
  LOCAL_USER_ID,
  type AutomationTask,
  type ChatAction,
  type ChatClarification,
  type ChatClarificationOption,
  type ChatMessage,
  type ChatSession,
  type Command,
  type DailySummary,
  type HabitCheckIn,
  type MoodEntry,
  type PendingAction,
  type Schedule,
  type ScheduleCategory,
  type Task,
  type ToolName,
  type ToolRiskLevel,
} from '@workbeach/shared'
import {
  listAutomationTasks,
  listChatMessages,
  listFocusSessions,
  listHabitCheckIns,
  listMoodEntries,
  listNotes,
  listPendingActions,
  listSchedules,
  listTasks,
  saveAutomationTasks,
  saveHabitCheckIns,
  saveMoodEntries,
  saveNotes,
  savePendingActions,
  saveSchedules,
  saveTasks,
  todayKey,
} from '../../mocks/db'
import { formatDate, periodRange } from '../../lib/date'
import { summarizeDay } from './daily-summary'
import {
  MOOD_LABELS,
  detectMood,
  extractMentionedSchedule,
  extractMentionedTask,
  extractScheduleTitle,
  extractTaskKeyword,
  extractTitle,
  formatDailySummaryText,
  formatFocusMinutes,
  hashString,
  inferTaskCategory,
  isExplicitCancel,
  matchCompleteTask,
  matchMentionedTasks,
  isExplicitConfirmation,
  parseClockTime,
  parseHabitCommand,
  parseOrdinal,
  parseTargetDate,
  parseTaskCycle,
  splitClauses,
} from './logic'

export interface ChatReply {
  content: string
  riskLevel?: ToolRiskLevel
  actions?: ChatAction[]
  clarification?: ChatClarification
  dailySummary?: DailySummary
  pendingAction?: PendingAction
}

const newId = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

function makeCommand(
  type: ToolName,
  payload: Record<string, unknown>,
  idempotencyKey: string,
): Command {
  const now = nowIso()
  return {
    id: newId(),
    type,
    payload,
    trigger: { type: 'immediate' },
    userId: LOCAL_USER_ID,
    status: 'pending',
    idempotencyKey: hashString(`${LOCAL_USER_ID}:${type}:${idempotencyKey}`),
    source: 'chat',
    createdAt: now,
    updatedAt: now,
  }
}

function createPendingAction(command: Command, preview: string): PendingAction {
  const expiresAt = new Date(Date.now() + 10 * 60_000).toISOString()
  return {
    id: newId(),
    actionHash: hashString(`${command.userId}:${command.idempotencyKey}:${JSON.stringify(command.payload)}`),
    userId: LOCAL_USER_ID,
    status: 'pending',
    command,
    preview,
    expiresAt,
    createdAt: nowIso(),
  }
}

function dateLabel(date: string, today: string): string {
  if (date === today) return '今天'
  if (date === formatDate(new Date(new Date(`${today}T00:00:00`).getTime() + 86_400_000))) return '明天'
  return date
}

/** 执行已通过闸门的命令，真正写 db.ts（localStorage），返回可撤销的结构化回执 */
export function executeCommand(command: Command): ChatAction {
  const payload = command.payload
  const today = todayKey()

  switch (command.type) {
    case 'create_task': {
      const title = String(payload.title)
      const category = payload.category === 'work' ? 'work' : 'study'
      const cycle = payload.cycle === 'week' || payload.cycle === 'month' ? payload.cycle : 'day'
      const focusDate = payload.focusDate ? String(payload.focusDate) : undefined
      const now = nowIso()
      const task: Task = {
        id: newId(),
        title,
        status: 'todo',
        category,
        cycle,
        focusDate,
        createdAt: now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      saveTasks([...listTasks(), task])
      return {
        id: newId(),
        type: 'create_task',
        label: `已新增${category === 'work' ? '工作' : '学习'}任务 · ${title}`,
        detail: focusDate ? `${dateLabel(focusDate, today)}${cycle === 'day' ? '' : ` · ${cycle === 'week' ? '周' : '月'}任务`}` : undefined,
        entityType: 'task',
        entityId: task.id,
        targetPath: '/today',
        undoable: true,
        undo: { entityType: 'task', entityId: task.id, method: 'DELETE', path: `${API_ENDPOINTS.tasks}/${task.id}` },
      }
    }
    case 'done_task': {
      const taskId = String(payload.taskId)
      const tasks = listTasks()
      const index = tasks.findIndex((item) => item.id === taskId)
      if (index < 0) {
        return { id: newId(), type: 'done_task', label: '任务已不存在，未做改动' }
      }
      const current = tasks[index]
      const nextDate = payload.focusDate ? String(payload.focusDate) : undefined
      const updated: Task = {
        ...current,
        status: nextDate ? current.status : 'done',
        focusDate: nextDate ?? current.focusDate,
        updatedAt: nowIso(),
      }
      tasks[index] = updated
      saveTasks(tasks)
      return {
        id: newId(),
        type: 'done_task',
        label: `${nextDate ? '已改期' : '已完成'} · ${updated.title}`,
        detail: nextDate ? `${current.focusDate ?? '未设日期'} → ${nextDate}` : undefined,
        entityType: 'task',
        entityId: updated.id,
        targetPath: '/today',
        undoable: true,
        undo: {
          entityType: 'task',
          entityId: updated.id,
          method: 'PATCH',
          path: `${API_ENDPOINTS.tasks}/${updated.id}`,
          body: nextDate ? { focusDate: current.focusDate ?? null } : { status: 'todo' },
        },
      }
    }
    case 'create_schedule': {
      const title = String(payload.title)
      const date = String(payload.date ?? today)
      const startTime = payload.startTime ? String(payload.startTime) : undefined
      const now = nowIso()
      const allowedCategories: ScheduleCategory[] = ['study', 'work', 'health', 'life']
      const category = allowedCategories.find((item) => item === payload.category)
      const item: Schedule = {
        id: newId(),
        title,
        date,
        startTime,
        category,
        done: false,
        createdAt: now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      saveSchedules([...listSchedules(), item])
      return {
        id: newId(),
        type: 'create_schedule',
        label: `已新增日程 · ${title}`,
        detail: `${dateLabel(date, today)}${startTime ? ` ${startTime}` : ''}`,
        entityType: 'schedule',
        entityId: item.id,
        targetPath: '/today',
        undoable: true,
        undo: { entityType: 'schedule', entityId: item.id, method: 'DELETE', path: `${API_ENDPOINTS.schedules}/${item.id}` },
      }
    }
    case 'done_schedule': {
      const scheduleId = String(payload.scheduleId)
      const items = listSchedules()
      const index = items.findIndex((item) => item.id === scheduleId)
      if (index < 0) {
        return { id: newId(), type: 'done_schedule', label: '安排已不存在，未做改动' }
      }
      const current = items[index]
      const updated: Schedule = { ...current, done: true, updatedAt: nowIso() }
      items[index] = updated
      saveSchedules(items)
      return {
        id: newId(),
        type: 'done_schedule',
        label: `已完成 · ${updated.title}`,
        detail: dateLabel(updated.date, today),
        entityType: 'schedule',
        entityId: updated.id,
        targetPath: '/today',
        undoable: true,
        undo: {
          entityType: 'schedule',
          entityId: updated.id,
          method: 'PATCH',
          path: `${API_ENDPOINTS.schedules}/${updated.id}`,
          body: { done: false },
        },
      }
    }
    case 'reschedule_schedule': {
      const scheduleId = String(payload.scheduleId)
      const target = String(payload.date)
      const items = listSchedules()
      const index = items.findIndex((item) => item.id === scheduleId)
      if (index < 0) {
        return { id: newId(), type: 'reschedule_schedule', label: '安排已不存在，未做改动' }
      }
      const current = items[index]
      const updated: Schedule = { ...current, date: target, updatedAt: nowIso() }
      items[index] = updated
      saveSchedules(items)
      return {
        id: newId(),
        type: 'reschedule_schedule',
        label: `已改期 · ${updated.title}`,
        detail: `${current.date} → ${target}`,
        entityType: 'schedule',
        entityId: updated.id,
        targetPath: '/today',
        undoable: true,
        undo: {
          entityType: 'schedule',
          entityId: updated.id,
          method: 'PATCH',
          path: `${API_ENDPOINTS.schedules}/${updated.id}`,
          body: { date: current.date },
        },
      }
    }
    case 'create_note': {
      const content = String(payload.content)
      const now = nowIso()
      const note = {
        id: newId(),
        content,
        pinned: false,
        tags: [],
        createdAt: now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      saveNotes([note, ...listNotes()])
      return {
        id: newId(),
        type: 'create_note',
        label: `已记下灵感 · ${content.slice(0, 28)}${content.length > 28 ? '…' : ''}`,
        entityType: 'note',
        entityId: note.id,
        targetPath: '/inspiration',
        undoable: true,
        undo: { entityType: 'note', entityId: note.id, method: 'DELETE', path: `${API_ENDPOINTS.notes}/${note.id}` },
      }
    }
    case 'upsert_mood': {
      const mood = payload.mood as MoodEntry['mood']
      const date = String(payload.date ?? today)
      const entries = listMoodEntries()
      const index = entries.findIndex((item) => item.date === date)
      const previous = index >= 0 ? entries[index] : undefined
      const now = nowIso()
      const entry: MoodEntry = {
        id: previous?.id ?? newId(),
        date,
        mood,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      if (index >= 0) entries[index] = entry
      else entries.push(entry)
      saveMoodEntries(entries)
      return {
        id: newId(),
        type: 'upsert_mood',
        label: `已记录心情 · ${MOOD_LABELS[mood]}`,
        detail: dateLabel(date, today),
        entityType: 'mood',
        entityId: entry.id,
        targetPath: '/today',
        undoable: true,
        undo: previous
          ? { entityType: 'mood', entityId: entry.id, method: 'PATCH', path: `${API_ENDPOINTS.moods}/${date}`, body: { mood: previous.mood } }
          : { entityType: 'mood', entityId: entry.id, method: 'DELETE', path: `${API_ENDPOINTS.moods}/${date}` },
      }
    }
    case 'check_in_habit': {
      const habitId = String(payload.habitId)
      const date = String(payload.date ?? today)
      const items = listHabitCheckIns()
      const index = items.findIndex((item) => item.habitId === habitId && item.date === date)
      const previous = index >= 0 ? items[index] : undefined
      const now = nowIso()
      const checkedInAt = payload.checkedInAt
        ? `${date}T${String(payload.checkedInAt).slice(0, 5)}:00.000Z`
        : undefined
      const record: HabitCheckIn = {
        id: previous?.id ?? newId(),
        habitId,
        date,
        done: payload.done === undefined ? true : Boolean(payload.done),
        waterMl: payload.waterMl === undefined ? previous?.waterMl : Number(payload.waterMl),
        weightKg: payload.weightKg === undefined ? previous?.weightKg : Number(payload.weightKg),
        checkedInAt: checkedInAt ?? previous?.checkedInAt,
        selectedItems: previous?.selectedItems,
        reason: previous?.reason,
        createdAt: previous?.createdAt ?? now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      if (index >= 0) items[index] = record
      else items.push(record)
      saveHabitCheckIns(items)
      const habitName = HEALTH_HABITS.find((item) => item.id === habitId)?.name ?? '习惯'
      const detail = payload.waterMl ? `${payload.waterMl} 毫升` : payload.weightKg ? `${payload.weightKg} kg` : checkedInAt ? `${String(payload.checkedInAt).slice(0, 5)}` : undefined
      return {
        id: newId(),
        type: 'check_in_habit',
        label: `已打卡 · ${habitName}${detail ? ` ${detail}` : ''}`,
        detail: dateLabel(date, today),
        entityType: 'habit-check-in',
        entityId: record.id,
        targetPath: '/health',
        undoable: true,
        undo: previous
          ? { entityType: 'habit-check-in', entityId: record.id, method: 'DELETE', path: `${API_ENDPOINTS.habitCheckIns}/${record.id}` }
          : { entityType: 'habit-check-in', entityId: record.id, method: 'DELETE', path: `${API_ENDPOINTS.habitCheckIns}/${record.id}` },
      }
    }
    case 'create_automation': {
      const name = String(payload.name)
      const schedule = String(payload.schedule)
      const now = nowIso()
      const task: AutomationTask = {
        id: newId(),
        name,
        schedule,
        status: 'active',
        trigger: { type: 'cron', cron: schedule },
        handler: 'command',
        config: { commandType: payload.commandType as ToolName | undefined },
        createdAt: now,
        updatedAt: now,
        userId: LOCAL_USER_ID,
      }
      saveAutomationTasks([task, ...listAutomationTasks()])
      return {
        id: newId(),
        type: 'create_automation',
        label: `已创建自动化 · ${name}`,
        detail: `${schedule} · 由 CowAgent 统一调度`,
        entityType: 'automation',
        entityId: task.id,
        targetPath: '/automation',
        undoable: true,
        undo: { entityType: 'automation', entityId: task.id, method: 'DELETE', path: `${API_ENDPOINTS.automation}/${task.id}` },
      }
    }
    case 'reschedule_task': {
      return executeCommand({
        ...command,
        type: 'done_task',
        payload: { taskId: String(payload.taskId), focusDate: String(payload.focusDate) },
      })
    }
    default:
      return { id: newId(), type: command.type, label: '暂不支持的操作' }
  }
}

function clarificationReply(reason: string, question: string, options: ChatClarificationOption[]): ChatReply {
  return {
    content: question,
    riskLevel: 'L1',
    clarification: { reason, question, options },
  }
}

function lastAssistantMessage(sessionId: string): ChatMessage | undefined {
  return listChatMessages(sessionId)
    .filter((item) => item.role === 'assistant')
    .slice(-1)[0]
}

function pendingForSession(sessionId: string): PendingAction | undefined {
  const pendingIds = new Set(
    listChatMessages(sessionId)
      .map((item) => item.pendingActionId)
      .filter((id): id is string => Boolean(id)),
  )
  return listPendingActions().find(
    (item) =>
      item.status === 'pending' &&
      pendingIds.has(item.id) &&
      new Date(item.expiresAt).getTime() > Date.now(),
  )
}

/** 规则式意图解析：L0 只读问答 + L1 新增/勾选 + L2 差异确认 + L3 拒绝删除 */
export function runChatTurn(content: string, session: ChatSession): ChatReply {
  const text = content.trim()
  const today = todayKey()
  const pending = pendingForSession(session.id)
  const lastClarification = lastAssistantMessage(session.id)?.clarification

  // 0. 高风险确认闸门：只有显式确认且 hash/有效期匹配才执行
  if (pending) {
    if (isExplicitCancel(text)) {
      savePendingActions(listPendingActions().map((item) =>
        item.id === pending.id ? { ...item, status: 'canceled' } : item,
      ))
      return { content: '已取消，未做任何改动。' }
    }
    const confirmed =
      isExplicitConfirmation(text) ||
      (lastClarification?.pendingActionId === pending.id &&
        lastClarification.options.some((option) => option.value === 'confirm' && text === option.label))
    if (confirmed) {
      const expectedHash = hashString(
        `${pending.command.userId}:${pending.command.idempotencyKey}:${JSON.stringify(pending.command.payload)}`,
      )
      if (pending.actionHash !== expectedHash) {
        return { content: '确认信息已失效，请重新发起这次操作。' }
      }
      savePendingActions(listPendingActions().map((item) =>
        item.id === pending.id ? { ...item, status: 'confirmed' } : item,
      ))
      const action = executeCommand(pending.command)
      return {
        content: '已按确认执行：',
        riskLevel: 'L2',
        actions: [action],
      }
    }
  }

  // 1. 澄清/追问的承接（「按第一个」「学习」「某个候选值」）
  if (lastClarification && lastClarification.options.length > 0) {
    const chosen = lastClarification.options.find(
      (option) => option.value === text || option.label === text,
    ) ?? (/^(第一个|第1个|选一|按第一个)$/.test(text) ? lastClarification.options[0] : undefined)
    if (chosen && !lastClarification.pendingActionId) {
      return resolveClarification(lastClarification, chosen.value, session.id)
    }
  }

  // 2. L3 删除 / 批量 / 不可逆：不开放删除工具，只定位条目 + 跳转原页
  if (/(删除|删掉|清空|移除|清掉|全部删)/.test(text)) {
    return blockedDeletionReply(text)
  }

  const clauses = splitClauses(text)
  const contents: string[] = []
  const actions: ChatAction[] = []
  let clarification: ChatClarification | undefined
  let dailySummary: DailySummary | undefined
  let pendingAction: PendingAction | undefined
  let riskLevel: ToolRiskLevel | undefined
  // 多句承接：前一分句提及或新建的任务/安排，供后续「已完成 / 勾上」省略宾语时引用
  let carried: { entity: 'task' | 'schedule'; keyword: string } | undefined

  for (const clause of clauses) {
    const mentionTask = extractMentionedTask(clause)
    const mentionSchedule = extractMentionedSchedule(clause)
    if (mentionTask) {
      carried = { entity: 'task', keyword: mentionTask }
      continue
    }
    if (mentionSchedule) {
      carried = { entity: 'schedule', keyword: mentionSchedule }
      continue
    }
    const expanded =
      matchCompleteTask(clause) && !extractTaskKeyword(clause) && carried
        ? `${clause}${carried.entity === 'schedule' ? ' 今日安排 ' : ' '}${carried.keyword}`
        : clause
    const reply = runClause(expanded, today)
    if (reply.content) contents.push(reply.content)
    if (reply.actions) actions.push(...reply.actions)
    if (reply.clarification && !clarification) clarification = reply.clarification
    if (reply.dailySummary && !dailySummary) dailySummary = reply.dailySummary
    if (reply.pendingAction && !pendingAction) pendingAction = reply.pendingAction
    if (reply.riskLevel && (riskLevel === undefined || reply.riskLevel > riskLevel)) {
      riskLevel = reply.riskLevel
    }
    const createdTask = reply.actions?.find((item) => item.type === 'create_task' && item.entityId)
    const createdSchedule = reply.actions?.find((item) => item.type === 'create_schedule' && item.entityId)
    if (createdTask?.entityId) {
      const found = listTasks().find((item) => item.id === createdTask.entityId)
      if (found) carried = { entity: 'task', keyword: found.title }
    } else if (createdSchedule?.entityId) {
      const found = listSchedules().find((item) => item.id === createdSchedule.entityId)
      if (found) carried = { entity: 'schedule', keyword: found.title }
    } else if (matchCompleteTask(expanded)) {
      const keyword = extractTaskKeyword(expanded)
      if (keyword) carried = { entity: /(安排|日程)/.test(expanded) ? 'schedule' : 'task', keyword }
    }
  }

  if (pendingAction) {
    savePendingActions([pendingAction, ...listPendingActions()])
  }

  return {
    content: contents.join('\n') || '我没太理解这句话，可以换个说法，或点下面的快捷指令试试。',
    riskLevel,
    actions: actions.length ? actions : undefined,
    clarification,
    dailySummary,
    pendingAction,
  }
}

function resolveClarification(
  clarification: ChatClarification,
  value: string,
  sessionId: string,
): ChatReply {
  const history = listChatMessages(sessionId).filter((item) => item.role === 'user')
  const original = history.slice(-2)[0]?.content ?? ''
  const today = todayKey()

  if (clarification.reason === 'ambiguous-task') {
    const task = listTasks().find((item) => item.id === value)
    if (!task) return { content: '这条任务已经不存在了。' }
    const action = executeCommand(makeCommand('done_task', { taskId: task.id }, `${task.id}:done`))
    return { content: '已按你选中的条目执行：', riskLevel: 'L1', actions: [action] }
  }
  if (clarification.reason === 'ambiguous-schedule') {
    const schedule = listSchedules().find((item) => item.id === value)
    if (!schedule) return { content: '这条安排已经不存在了。' }
    const action = executeCommand(makeCommand('done_schedule', { scheduleId: schedule.id }, `${schedule.id}:done`))
    return { content: '已按你选中的安排执行：', riskLevel: 'L1', actions: [action] }
  }
  if (clarification.reason === 'missing-category') {
    const parsedDate = parseTargetDate(original, today)
    const title = extractTitle(original, /任务|加个|新增|新建|添加/)
    const cycle = parseTaskCycle(original)
    const action = executeCommand(
      makeCommand('create_task', {
        title,
        category: value === 'work' ? 'work' : 'study',
        cycle,
        focusDate: parsedDate?.date ?? today,
      }, `${title}:${value}`),
    )
    return { content: '已按你选中的分类执行：', riskLevel: 'L1', actions: [action] }
  }
  if (clarification.reason === 'ambiguous-date') {
    const clause = `${original} ${value}`
    return runClause(clause, today)
  }
  return { content: '请重新说明一下你的意思。' }
}

function blockedDeletionReply(text: string): ChatReply {
  const tasks = listTasks().filter((task) =>
    text.includes(task.title) || (task.title.length >= 2 && text.includes(task.title.slice(0, 2))),
  )
  const notes = listNotes().filter((note) => note.content.includes(text.replace(/删除|删掉|清空|灵感|任务/g, '').trim()))
  const targets = [
    ...tasks.map((task) => `「${task.title}」→ 今日页`),
    ...notes.slice(0, 3).map((note) => `「${note.content.slice(0, 18)}」→ 灵感页`),
  ]
  const guidance = targets.length
    ? `我找到了 ${targets.length} 条可能相关的记录：${targets.slice(0, 3).join('；')}。`
    : '聊天不开放删除能力，避免误删。'
  return {
    content: `${guidance}\n删除与清空请到对应页面手动操作（L3 高风险操作不会在聊天里直接执行）。`,
    riskLevel: 'L3',
    clarification: {
      reason: 'blocked-delete',
      question: '需要跳转到原页面处理吗？',
      options: [
        { id: 'today', label: '打开今日页', value: '/today' },
        { id: 'inspiration', label: '打开灵感页', value: '/inspiration' },
      ],
    },
  }
}

function runClause(clause: string, today: string): ChatReply {
  const text = clause.trim()
  const parsedDate = parseTargetDate(text, today)

  // 自动化定义（聊天是输入面，CowAgent 负责定时触发；先于当日日报预览判定）
  if (/(每天|每周[一二三四五六日天]?|每月\d+[日号]?|定时)/.test(text) && /建|创建|推|整理|提醒|自动/.test(text) && !/有哪些|列出/.test(text)) {
    const scheduleMatch = text.match(/(每天|每周[一二三四五六日天]?|每月\d+[日号]?)(\s*(?:上午|下午|晚上|早上|中午)?\s*\d{1,2}[:：点]\d{0,2})?/)
    const schedule = scheduleMatch ? scheduleMatch[0].replace(/\s+/g, ' ') : '手动触发'
    const name = text.replace(/^(帮我|请|给我)?/, '').slice(0, 28)
    const commandType: ToolName = /推|日报|小结/.test(text) ? 'get_daily_summary' : 'create_task'
    const action = executeCommand(makeCommand('create_automation', { name, schedule, commandType }, `${name}:${schedule}`))
    return { content: '已按统一 Command 模型记下自动化定义（暂不自建 cron，由 CowAgent 调度）：', riskLevel: 'L1', actions: [action] }
  }

  // L0 日报 / 推送预览
  if (/日报|今日小结|今天小结|推送今日|推送到微信|推到微信|今天推送/.test(text)) {
    const date = parsedDate?.date ?? today
    const summary = summarizeDay(date)
    const pushHint = /推送|推到微信/.test(text) ? '\n（阶段 1 为预览 + 模拟发送，微信推送由后期 CowAgent 负责）' : ''
    return {
      content: formatDailySummaryText(summary) + pushHint,
      riskLevel: 'L0',
      dailySummary: summary,
    }
  }

  // L0 只读查询
  const readReply = runReadOnly(text, today, parsedDate?.date ?? today)
  if (readReply) return readReply

  // L1 记灵感
  if (/记个灵感|记条灵感|记一下|记个想法|灵感[：:]/.test(text)) {
    const content = extractTitle(text, /记个灵感|记条灵感|记一下|记个想法|灵感[：:]|帮我|请/)
    if (!content) {
      return clarificationReply('missing-note', '想记点什么？把内容发给我就行。', [])
    }
    const action = executeCommand(makeCommand('create_note', { content }, `${content}:${Date.now()}`))
    return { content: '已存进灵感（与今日页便签、灵感页同源）：', riskLevel: 'L1', actions: [action] }
  }

  // L1 新增日程
  if (
    !matchCompleteTask(text) &&
    !/(改到|挪到|推迟到|顺延到)/.test(text) &&
    ((/日程|约了|预约|开会|见面/.test(text) || /安排.*\d/.test(text) || /加个安排|加一条安排/.test(text)) && !/任务/.test(text))
  ) {
    const title = extractScheduleTitle(text)
    if (!title) return clarificationReply('missing-schedule', '日程标题是什么？比如「下午三点约了牙医」。', [])
    const time = parseClockTime(text)
    const date = parsedDate?.date ?? today
    const action = executeCommand(makeCommand('create_schedule', { title, date, startTime: time }, `${title}:${date}:${time ?? ''}`))
    return { content: '已加入今日安排：', riskLevel: 'L1', actions: [action] }
  }

  // L1 健康打卡
  const habit = parseHabitCommand(text)
  if (habit && !/任务|日程/.test(text)) {
    if (!habit.done && !habit.checkedInAt) {
      return clarificationReply('missing-habit-time', `「${habit.label}」几点打卡？比如「早睡 23:20」。`, [])
    }
    const payload: Record<string, unknown> = {
      habitId: habit.habitId,
      date: parsedDate?.date ?? today,
      done: habit.done,
    }
    if (habit.waterMl !== undefined) payload.waterMl = habit.waterMl
    if (habit.weightKg !== undefined) payload.weightKg = habit.weightKg
    if (habit.checkedInAt) payload.checkedInAt = habit.checkedInAt
    const action = executeCommand(makeCommand('check_in_habit', payload, `${habit.habitId}:${payload.date}:${Date.now()}`))
    return { content: '已记录健康打卡：', riskLevel: 'L1', actions: [action] }
  }

  // L2 覆盖历史：改期 / 覆盖当天心情
  const reschedule = text.match(/(?:把)?(.+?)(?:改到|挪到|推迟到|顺延到)(.+)/)
  if (reschedule) {
    const target = parseTargetDate(reschedule[2], today)?.date
    if (!target) return clarificationReply('ambiguous-date', '想改到哪一天？比如「明天」或「12 月 25 日」。', [])
    if (/(安排|日程)/.test(text)) {
      const daySchedules = listSchedules().filter((item) => item.date === today)
      const ordinal = parseOrdinal(text)
      const byOrdinal = ordinal !== null && ordinal >= 1 && ordinal <= daySchedules.length
        ? [daySchedules[ordinal - 1]]
        : []
      const keyword = reschedule[1]
        .replace(/任务|安排|日程|第[一二两三四五六七八九十\d]{1,2}[项条个]|中|里|那条|这个|的/g, '')
        .trim()
      const matches = byOrdinal.length ? byOrdinal : matchMentionedTasks(reschedule[1], listSchedules())
      if (matches.length !== 1) return ambiguousTaskReply(keyword || reschedule[1], '改期', true)
      const schedule = matches[0]
      const command = makeCommand('reschedule_schedule', { scheduleId: schedule.id, date: target }, `${schedule.id}:${target}`)
      const pendingAction = createPendingAction(command, `${schedule.title}：${schedule.date} → ${target}`)
      return {
        content: `你要把安排「${schedule.title}」从 ${schedule.date} 改到 ${target}。这是修改已有记录，请确认：`,
        riskLevel: 'L2',
        clarification: {
          reason: 'confirm-pending',
          question: `${pendingAction.preview}（原值 → 新值）`,
          pendingActionId: pendingAction.id,
          options: [
            { id: 'confirm', label: '确认执行', value: 'confirm' },
            { id: 'cancel', label: '取消', value: 'cancel' },
          ],
        },
        pendingAction,
      }
    }
    const keyword = reschedule[1].replace(/任务|那条|这个|的/g, '').trim()
    const matches = listTasks().filter((task) => keyword && task.title.includes(keyword))
    if (matches.length !== 1) {
      return ambiguousTaskReply(keyword || reschedule[1], '改期')
    }
    const task = matches[0]
    const command = makeCommand('reschedule_task', { taskId: task.id, focusDate: target }, `${task.id}:${target}`)
    const pendingAction = createPendingAction(
      command,
      `${task.title}：${task.focusDate ?? '未设日期'} → ${target}`,
    )
    return {
      content: `你要把「${task.title}」从 ${task.focusDate ?? '未设日期'} 改到 ${target}。这是修改已有记录，请确认：`,
      riskLevel: 'L2',
      clarification: {
        reason: 'confirm-pending',
        question: `${pendingAction.preview}（原值 → 新值）`,
        pendingActionId: pendingAction.id,
        options: [
          { id: 'confirm', label: '确认执行', value: 'confirm' },
          { id: 'cancel', label: '取消', value: 'cancel' },
        ],
      },
      pendingAction,
    }
  }

  const mood = detectMood(text)
  if (mood && !/任务|日程|灵感/.test(text)) {
    const date = parsedDate?.date ?? today
    const existing = listMoodEntries().find((item) => item.date === date)
    if (existing && existing.mood !== mood) {
      const command = makeCommand('upsert_mood', { mood, date }, `${date}:${mood}`)
      const pendingAction = createPendingAction(
        command,
        `心情（${date}）：${MOOD_LABELS[existing.mood]} → ${MOOD_LABELS[mood]}`,
      )
      return {
        content: `${date} 的心情已经记过「${MOOD_LABELS[existing.mood]}」，改为「${MOOD_LABELS[mood]}」会覆盖历史记录，请确认：`,
        riskLevel: 'L2',
        clarification: {
          reason: 'confirm-pending',
          question: `${pendingAction.preview}（原值 → 新值）`,
          pendingActionId: pendingAction.id,
          options: [
            { id: 'confirm', label: '确认执行', value: 'confirm' },
            { id: 'cancel', label: '取消', value: 'cancel' },
          ],
        },
        pendingAction,
      }
    }
    if (existing && existing.mood === mood) {
      return { content: `${date} 已经是「${MOOD_LABELS[mood]}」了，无需重复记录。`, riskLevel: 'L0' }
    }
    const action = executeCommand(makeCommand('upsert_mood', { mood, date }, `${date}:${mood}`))
    return { content: '已记录今天的心情：', riskLevel: 'L1', actions: [action] }
  }

  // L1 勾选完成（任务与今日安排同款操作，支持一次勾选多条 / 按序号定位）
  if (matchCompleteTask(text)) {
    if (/(安排|日程)/.test(text)) {
      const allSchedules = listSchedules()
      const undone = allSchedules.filter((item) => !item.done)
      const daySchedules = allSchedules.filter((item) => item.date === today)
      const ordinal = parseOrdinal(text)
      const byOrdinal = ordinal !== null && ordinal >= 1 && ordinal <= daySchedules.length
        ? [daySchedules[ordinal - 1]]
        : []
      const mentioned = (byOrdinal.length ? byOrdinal : matchMentionedTasks(text, undone)).filter((item) => !item.done)
      if (mentioned.length > 0) {
        const actions = mentioned.map((item) =>
          executeCommand(makeCommand('done_schedule', { scheduleId: item.id }, `${item.id}:done`)),
        )
        return {
          content: actions.length > 1 ? `已勾选完成 ${actions.length} 项安排：` : '已勾选完成安排：',
          riskLevel: 'L1',
          actions,
        }
      }
      const mentionedDone = matchMentionedTasks(text, allSchedules)
      if (mentionedDone.length > 0) {
        return {
          content: `「${mentionedDone.map((item) => item.title).join('」「')}」已经完成，无需重复勾选。`,
          riskLevel: 'L0',
        }
      }
      const keyword = extractTaskKeyword(text)
      const needle = keyword.toLowerCase().replace(/\s+/g, '')
      const candidates = undone.filter((item) => item.date === today).filter((item) => {
        if (!needle) return true
        const hay = item.title.toLowerCase().replace(/\s+/g, '')
        return hay.includes(needle) || (hay.length >= 2 && needle.includes(hay))
      })
      if (candidates.length !== 1) return ambiguousTaskReply(keyword, '勾选', true)
      const action = executeCommand(makeCommand('done_schedule', { scheduleId: candidates[0].id }, `${candidates[0].id}:done`))
      return { content: '已勾选完成安排：', riskLevel: 'L1', actions: [action] }
    }
    const keyword = extractTaskKeyword(text)
    const allTasks = listTasks()
    const todoTasks = allTasks.filter((task) => task.status === 'todo')
    const mentioned = matchMentionedTasks(text, todoTasks)
    if (mentioned.length > 0) {
      const actions = mentioned.map((task) =>
        executeCommand(makeCommand('done_task', { taskId: task.id }, `${task.id}:done`)),
      )
      return {
        content: actions.length > 1 ? `已勾选完成 ${actions.length} 项：` : '已勾选完成：',
        riskLevel: 'L1',
        actions,
      }
    }
    const mentionedDone = matchMentionedTasks(text, allTasks)
    if (mentionedDone.length > 0) {
      return {
        content: `「${mentionedDone.map((task) => task.title).join('」「')}」已经完成，无需重复勾选。`,
        riskLevel: 'L0',
      }
    }
    const needle = keyword.toLowerCase().replace(/\s+/g, '')
    const candidates = todoTasks.filter((task) => {
      if (!needle) return true
      const hay = task.title.toLowerCase().replace(/\s+/g, '')
      return hay.includes(needle) || (hay.length >= 2 && needle.includes(hay))
    })
    if (candidates.length !== 1) return ambiguousTaskReply(keyword, '勾选')
    const action = executeCommand(makeCommand('done_task', { taskId: candidates[0].id }, `${candidates[0].id}:done`))
    return { content: '已勾选完成：', riskLevel: 'L1', actions: [action] }
  }

  // L1 新增任务（「今日安排第 N 项：」是定位查询，不当作新增任务）
  if (
    /(加个|新增|新建|添加|加一条)/.test(text) &&
    !/(?:今日|今天|明天|当日)?(?:安排|日程)(?:中|里)?(?:第[一二两三四五六七八九十\d]{1,2}[项条个])?[：:]/.test(text) &&
    (/任务|：|:|《|「/.test(text) || inferTaskCategory(text))
  ) {
    const title = extractTitle(text, /加个|新增|新建|添加|加一条|安排|任务[：:]?/)
    if (!title) return clarificationReply('missing-task', '任务内容是什么？比如「加个工作任务：明天交周报」。', [])
    const category = inferTaskCategory(`${text} ${title}`)
    if (!category) {
      return clarificationReply(
        'missing-category',
        `「${title}」算学习还是工作？先选一个分类，我再帮你记下。`,
        [
          { id: 'study', label: '学习', value: 'study' },
          { id: 'work', label: '工作', value: 'work' },
        ],
      )
    }
    if (parsedDate?.ambiguous) {
      return clarificationReply('ambiguous-date', parsedDate.ambiguous, [
        { id: 'monday', label: '下周一', value: parsedDate.date },
        { id: 'sunday', label: '下周日', value: formatDate(new Date(new Date(`${parsedDate.date}T00:00:00`).getTime() + 6 * 86_400_000)) },
      ])
    }
    const action = executeCommand(
      makeCommand('create_task', {
        title,
        category,
        cycle: parseTaskCycle(text),
        focusDate: parsedDate?.date ?? today,
      }, `${title}:${category}:${parsedDate?.date ?? today}`),
    )
    return { content: '已加入任务：', riskLevel: 'L1', actions: [action] }
  }

  return {
    content:
      '我可以帮你查当日小结 / 专注时长 / 待办 / 日程，也可以新增任务与日程、记灵感、记录心情和健康打卡。删除与覆盖历史不会在聊天里直接执行。',
    riskLevel: 'L0',
  }
}

function ambiguousTaskReply(keyword: string, verb: string, isSchedule = false): ChatReply {
  const noun = isSchedule ? '安排' : '任务'
  const matches = isSchedule
    ? listSchedules().filter((item) => !item.done && item.title.includes(keyword))
    : listTasks().filter((task) => task.status === 'todo' && task.title.includes(keyword))
  if (matches.length === 0) {
    return {
      content: `没找到可以${verb}的${keyword ? `「${keyword}」` : noun}，要我先帮你新增一条吗？`,
      riskLevel: 'L1',
    }
  }
  return clarificationReply(
    isSchedule ? 'ambiguous-schedule' : 'ambiguous-task',
    `找到 ${matches.length} 条相关${noun}，你说的是哪一条？`,
    matches.slice(0, 4).map((item) => ({
      id: item.id,
      label: isSchedule
        ? `${item.title}${('date' in item && item.date) ? `（${item.date}）` : ''}`
        : `${item.title}${('focusDate' in item && item.focusDate) ? `（${item.focusDate}）` : ''}`,
      value: item.id,
    })),
  )
}

function runReadOnly(text: string, today: string, date: string): ChatReply | null {
  if (/今天做了什么|今天完成了什么|完成了什么|完成了哪些|做了什么|总结一下今天|完成情况|今天怎么样/.test(text)) {
    const summary = summarizeDay(date)
    return { content: formatDailySummaryText(summary), riskLevel: 'L0', dailySummary: summary }
  }
  if (/专注|番茄/.test(text) && /多久|多少|时长|统计|周|月/.test(text)) {
    const period = /本月|这个月/.test(text) ? 'month' : /这周|本周|一周/.test(text) ? 'week' : 'day'
    const { from, to } = periodRange(date, period)
    const done = listFocusSessions().filter(
      (item) => item.status === 'completed' && item.date >= from && item.date <= to,
    )
    const minutes = done.reduce((sum, item) => sum + item.minutes, 0)
    return {
      content: `${from} ~ ${to} 共完成 ${done.length} 个番茄，专注 ${formatFocusMinutes(minutes)}。`,
      riskLevel: 'L0',
    }
  }
  if (/还剩几件|还剩.*任务|待办|没完成|未完成/.test(text)) {
    const todos = listTasks().filter(
      (task) => task.status === 'todo' && task.cycle === 'day' && task.focusDate === date,
    )
    return {
      content: todos.length
        ? `${dateLabel(date, today)}还有 ${todos.length} 件待办：\n${todos.map((task) => `· ${task.category === 'work' ? '工作' : '学习'} · ${task.title}`).join('\n')}`
        : `${dateLabel(date, today)}没有未完成的日任务。`,
      riskLevel: 'L0',
    }
  }
  if (
    /安排|日程/.test(text) &&
    /什么|哪些|看看|查|有|第[一二两三四五六七八九十\d]{1,2}[项条个]|[：:]/.test(text) &&
    !/(加个|新增|新建|添加|改到|挪到|推迟到|顺延到|删|勾|完成|做完)/.test(text)
  ) {
    const items = listSchedules().filter((item) => item.date === date)
    return {
      content: items.length
        ? `${dateLabel(date, today)}有 ${items.length} 条安排：\n${items.map((item, index) => `· ${index + 1}. ${item.startTime ?? '全天'} ${item.title}${item.done ? '（已完成）' : ''}`).join('\n')}\n可以说「把第 1 项勾了」来标记完成。`
        : `${dateLabel(date, today)}暂无安排。`,
      riskLevel: 'L0',
    }
  }
  if (/自动化/.test(text) && /有哪些|列出|看看|查/.test(text)) {
    const items = listAutomationTasks()
    return {
      content: items.length
        ? `已定义 ${items.length} 条自动化：\n${items.map((item) => `· ${item.name}（${item.schedule}）`).join('\n')}`
        : '目前还没有自动化任务定义。',
      riskLevel: 'L0',
    }
  }
  if (/灵感/.test(text) && /多少|几条|查|看看|有哪些/.test(text)) {
    const notes = listNotes()
    return {
      content: `灵感页共 ${notes.length} 条记录，最新一条：${notes[0] ? notes[0].content.slice(0, 40) : '暂无'}。`,
      riskLevel: 'L0',
    }
  }
  return null
}
