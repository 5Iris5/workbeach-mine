import { http, HttpResponse } from 'msw'
import {
  API_ENDPOINTS,
  LOCAL_USER_ID,
  type AutomationTask,
  type ChatMessage,
  type ChatSession,
  type ChatTurnResponse,
} from '@workbeach/shared'
import {
  listAutomationRuns,
  listAutomationTasks,
  listChatMessages,
  listChatSessions,
  listHabitCheckIns,
  listMoodEntries,
  listPendingActions,
  saveAutomationRuns,
  saveAutomationTasks,
  saveChatMessages,
  saveChatSessions,
  saveHabitCheckIns,
  saveMoodEntries,
  savePendingActions,
  todayKey,
} from '../db'
import { runChatTurn } from '../../features/chat/engine'
import { summarizeDay } from '../../features/chat/daily-summary'

const newId = () => crypto.randomUUID()
const nowIso = () => new Date().toISOString()

function param(request: Request, key: string): string | undefined {
  return new URL(request.url).searchParams.get(key) ?? undefined
}

function ensureSession(sessionId?: string): ChatSession {
  const sessions = listChatSessions()
  if (sessionId) {
    const found = sessions.find((item) => item.id === sessionId)
    if (found) return found
  }
  const now = nowIso()
  const created: ChatSession = {
    id: newId(),
    title: '新对话',
    createdAt: now,
    updatedAt: now,
    userId: LOCAL_USER_ID,
  }
  saveChatSessions([created, ...sessions])
  return created
}

export const chatHandlers = [
  http.get(API_ENDPOINTS.chatSessions, () => HttpResponse.json(listChatSessions())),

  http.post(API_ENDPOINTS.chatSessions, async ({ request }) => {
    const payload = (await request.json().catch(() => ({}))) as { title?: string }
    const now = nowIso()
    const session: ChatSession = {
      id: newId(),
      title: payload.title?.trim() || '新对话',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveChatSessions([session, ...listChatSessions()])
    return HttpResponse.json(session, { status: 201 })
  }),

  http.get(`${API_ENDPOINTS.chat}/messages`, ({ request }) => {
    const sessionId = param(request, 'sessionId')
    if (!sessionId) {
      return HttpResponse.json({ message: 'sessionId 必填' }, { status: 400 })
    }
    return HttpResponse.json(listChatMessages(sessionId))
  }),

  http.post(API_ENDPOINTS.chat, async ({ request }) => {
    const payload = (await request.json()) as { sessionId?: string; content?: string }
    const content = payload.content?.trim()
    if (!content) {
      return HttpResponse.json({ message: '消息内容不能为空' }, { status: 400 })
    }
    const session = ensureSession(payload.sessionId)
    const now = nowIso()
    const userMessage: ChatMessage = {
      id: newId(),
      role: 'user',
      content,
      createdAt: now,
      userId: LOCAL_USER_ID,
      sessionId: session.id,
    }
    saveChatMessages([...listChatMessages(), userMessage])

    const reply = runChatTurn(content, session)
    const assistantMessage: ChatMessage = {
      id: newId(),
      role: 'assistant',
      content: reply.content,
      createdAt: new Date(Date.now() + 1).toISOString(),
      userId: LOCAL_USER_ID,
      sessionId: session.id,
      riskLevel: reply.riskLevel,
      actions: reply.actions,
      clarification: reply.clarification,
      dailySummary: reply.dailySummary,
      pushPreview: Boolean(reply.dailySummary && /推送|推到微信/.test(content)),
      pendingActionId: reply.pendingAction?.id,
    }
    saveChatMessages([...listChatMessages(), assistantMessage])

    const updatedSession: ChatSession = {
      ...session,
      title:
        session.title === '新对话' && !reply.clarification?.pendingActionId
          ? content.slice(0, 18)
          : session.title,
      updatedAt: assistantMessage.createdAt,
    }
    saveChatSessions(
      listChatSessions().map((item) => (item.id === session.id ? updatedSession : item)),
    )

    const response: ChatTurnResponse = {
      session: updatedSession,
      userMessage,
      assistantMessage,
      pendingAction: reply.pendingAction,
    }
    return HttpResponse.json(response, { status: 201 })
  }),

  http.delete(`${API_ENDPOINTS.chatPendingActions}/:id`, ({ params }) => {
    const id = String(params.id)
    savePendingActions(
      listPendingActions().map((item) =>
        item.id === id ? { ...item, status: 'canceled' } : item,
      ),
    )
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.dailyReview, ({ request }) => {
    const date = param(request, 'date') ?? todayKey()
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return HttpResponse.json({ message: 'date 必须为 YYYY-MM-DD' }, { status: 400 })
    }
    return HttpResponse.json(summarizeDay(date))
  }),

  http.get(API_ENDPOINTS.automation, () => HttpResponse.json(listAutomationTasks())),

  http.post(API_ENDPOINTS.automation, async ({ request }) => {
    const payload = (await request.json()) as {
      name?: string
      schedule?: string
      handler?: AutomationTask['handler']
      trigger?: AutomationTask['trigger']
      config?: AutomationTask['config']
    }
    if (!payload.name || !payload.schedule) {
      return HttpResponse.json({ message: 'name 与 schedule 必填' }, { status: 400 })
    }
    const now = nowIso()
    const task: AutomationTask = {
      id: newId(),
      name: payload.name,
      schedule: payload.schedule,
      status: 'active',
      trigger: payload.trigger ?? { type: 'manual' },
      handler: payload.handler ?? 'command',
      config: payload.config,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveAutomationTasks([task, ...listAutomationTasks()])
    const run = {
      id: newId(),
      taskId: task.id,
      status: 'done' as const,
      startedAt: now,
      finishedAt: now,
      summary: '已创建自动化定义，等待 CowAgent 调度',
      userId: LOCAL_USER_ID,
    }
    saveAutomationRuns([run, ...listAutomationRuns()])
    return HttpResponse.json(task, { status: 201 })
  }),

  http.delete(`${API_ENDPOINTS.automation}/:id`, ({ params }) => {
    const id = String(params.id)
    saveAutomationTasks(listAutomationTasks().filter((item) => item.id !== id))
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.automationRuns, () => HttpResponse.json(listAutomationRuns())),

  http.delete(`${API_ENDPOINTS.habitCheckIns}/:id`, ({ params }) => {
    const id = String(params.id)
    saveHabitCheckIns(listHabitCheckIns().filter((item) => item.id !== id))
    return new HttpResponse(null, { status: 204 })
  }),

  http.delete(`${API_ENDPOINTS.moods}/:date`, ({ params }) => {
    const date = String(params.date)
    saveMoodEntries(listMoodEntries().filter((item) => item.date !== date))
    return new HttpResponse(null, { status: 204 })
  }),
]
