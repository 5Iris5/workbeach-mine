import { beforeAll, describe, expect, it } from 'vitest'
import { LOCAL_USER_ID, type ChatMessage, type ChatSession } from '@workbeach/shared'
import {
  listAutomationTasks,
  listChatMessages,
  listHabitCheckIns,
  listMoodEntries,
  listNotes,
  listPendingActions,
  listSchedules,
  listTasks,
  saveChatMessages,
  savePendingActions,
  saveSchedules,
  saveTasks,
  todayKey,
} from '../../mocks/db'
import { runChatTurn, type ChatReply } from './engine'

const store = new Map<string, string>()
const session: ChatSession = {
  id: 'test-chat-session',
  title: '测试会话',
  createdAt: new Date().toISOString(),
  updatedAt: new Date().toISOString(),
  userId: LOCAL_USER_ID,
}

beforeAll(() => {
  Object.defineProperty(globalThis, 'window', {
    configurable: true,
    value: {
      localStorage: {
        getItem: (key: string) => store.get(key) ?? null,
        setItem: (key: string, value: string) => void store.set(key, String(value)),
        removeItem: (key: string) => void store.delete(key),
      },
    },
  })
  listTasks() // 触发一次 seed
})

function send(content: string): ChatReply {
  const now = new Date().toISOString()
  const userMessage: ChatMessage = {
    id: crypto.randomUUID(),
    role: 'user',
    content,
    createdAt: now,
    userId: LOCAL_USER_ID,
    sessionId: session.id,
  }
  saveChatMessages([...listChatMessages(), userMessage])

  const reply = runChatTurn(content, session)
  const assistantMessage: ChatMessage = {
    id: crypto.randomUUID(),
    role: 'assistant',
    content: reply.content,
    createdAt: new Date(Date.now() + 1).toISOString(),
    userId: LOCAL_USER_ID,
    sessionId: session.id,
    riskLevel: reply.riskLevel,
    clarification: reply.clarification,
    pendingActionId: reply.pendingAction?.id,
  }
  saveChatMessages([...listChatMessages(), assistantMessage])
  if (reply.pendingAction) {
    savePendingActions([reply.pendingAction, ...listPendingActions()])
  }
  return reply
}

describe('chat rule-based engine (阶段 1)', () => {
  it('handles 10 write commands and writes through db.ts', () => {
    expect(send('加个工作任务：交周报 Q4').actions?.[0]?.type).toBe('create_task')
    expect(listTasks().some((task) => task.title === '交周报 Q4' && task.category === 'work')).toBe(true)

    expect(send('加个学习任务：读 30 页书').actions?.[0]?.type).toBe('create_task')
    expect(listTasks().some((task) => task.title === '读 30 页书' && task.category === 'study')).toBe(true)

    expect(send('下午三点约了牙医').actions?.[0]?.type).toBe('create_schedule')
    expect(listSchedules().some((item) => item.title === '牙医' && item.startTime === '15:00')).toBe(true)

    expect(send('记个灵感：把周末留给散步').actions?.[0]?.type).toBe('create_note')
    expect(listNotes().some((item) => item.content === '把周末留给散步')).toBe(true)

    expect(send('今天有点累').actions?.[0]?.type).toBe('upsert_mood')
    expect(listMoodEntries().find((item) => item.date === todayKey())?.mood).toBe('frown')

    expect(send('喝水 800 毫升').actions?.[0]?.type).toBe('check_in_habit')
    expect(listHabitCheckIns().some((item) => item.waterMl === 800)).toBe(true)

    expect(send('早睡 23:20').actions?.[0]?.type).toBe('check_in_habit')
    expect(listHabitCheckIns().some((item) => item.checkedInAt?.includes('23:20'))).toBe(true)

    const done = send('把交周报 Q4 勾了')
    expect(done.actions?.[0]?.undoable).toBe(true)
    expect(listTasks().find((task) => task.title === '交周报 Q4')?.status).toBe('done')

    expect(send('每天 21:30 把今天推到微信').actions?.[0]?.type).toBe('create_automation')
    expect(listAutomationTasks().some((item) => item.schedule.includes('21:30'))).toBe(true)

    const multi = send('加个工作任务：整理资料；加个学习任务：复习笔记')
    expect(multi.actions?.map((action) => action.type)).toEqual(['create_task', 'create_task'])
    expect(listTasks().some((task) => task.title === '整理资料')).toBe(true)
    expect(listTasks().some((task) => task.title === '复习笔记')).toBe(true)
  })

  it('answers 5 read-only questions without writing', () => {
    const before = listTasks().length
    expect(send('今天做了什么？').dailySummary?.date).toBe(todayKey())
    expect(send('这周专注了多久？').content).toContain('番茄')
    expect(send('今天还剩几件事？').content).toContain('待办')
    expect(send('明天有什么安排？').content).toContain('安排')
    expect(send('我有哪些自动化任务？').content).toContain('自动化')
    expect(listTasks().length).toBe(before)
  })

  it('requires explicit confirmation for L2 overwrite and never guesses', () => {
    const pending = send('今天很开心')
    expect(pending.riskLevel).toBe('L2')
    expect(pending.pendingAction?.preview).toContain('难过 → 开心')
    expect(listMoodEntries().find((item) => item.date === todayKey())?.mood).toBe('frown')

    const confirmed = send('确认执行')
    expect(confirmed.actions?.[0]?.type).toBe('upsert_mood')
    expect(listMoodEntries().find((item) => item.date === todayKey())?.mood).toBe('laugh')

    const reschedule = send('把读 30 页书改到明天')
    expect(reschedule.riskLevel).toBe('L2')
    expect(reschedule.pendingAction?.preview).toContain('→')
    expect(send('确认执行').actions?.[0]?.label).toContain('已改期')
  })

  it('blocks L3 deletion and offers original-page navigation only', () => {
    const before = listTasks().length
    const reply = send('删除任务')
    expect(reply.riskLevel).toBe('L3')
    expect(reply.clarification?.reason).toBe('blocked-delete')
    expect(listTasks().length).toBe(before)
  })

  it('asks for clarification when category or target is ambiguous', () => {
    const category = send('加个任务：买咖啡')
    expect(category.clarification?.reason).toBe('missing-category')
    expect(send('工作').actions?.[0]?.label).toContain('工作')

    const ambiguous = send('把任务勾了')
    expect(ambiguous.clarification?.reason).toBe('ambiguous-task')
    expect(ambiguous.clarification?.options.length).toBeGreaterThan(1)
    expect(send('按第一个').actions?.[0]?.label).toContain('已完成')
  })

  it('recognizes 勾选上 / 今日任务中的…这项 帮我勾选上 as write commands', () => {
    send('加个工作任务：研究ai机器人与mcp')
    const first = send('今日任务中的 研究ai机器人与mcp 这项 帮我勾选上')
    expect(first.riskLevel).toBe('L1')
    expect(first.actions?.[0]?.type).toBe('done_task')
    expect(listTasks().find((task) => task.title === '研究ai机器人与mcp')?.status).toBe('done')

    send('加个工作任务：研究AI机器人与MCP')
    const second = send('勾选上 研究ai机器人与mcp')
    expect(second.riskLevel).toBe('L1')
    expect(second.actions?.[0]?.type).toBe('done_task')
    expect(listTasks().find((task) => task.title === '研究AI机器人与MCP')?.status).toBe('done')

    const read = send('今天完成了什么？')
    expect(read.riskLevel).toBe('L0')
    expect(read.dailySummary?.date).toBe(todayKey())
  })

  it('splits multi-sentence input and carries the mentioned task into later clauses', () => {
    send('加个工作任务：研究ai机器人与mcp')
    const combined = send('今日任务：研究ai机器人与mcp。已完成。另外加个工作任务：聊天页功能初步完成前端部分')
    expect(combined.actions?.map((item) => item.type)).toEqual(['done_task', 'create_task'])
    expect(listTasks().find((task) => task.title === '研究ai机器人与mcp')?.status).toBe('done')
    expect(listTasks().some((task) => task.title === '聊天页功能初步完成前端部分' && task.category === 'work')).toBe(true)

    const createThenDone = send('加个工作任务：串联新建并勾选。已完成。')
    expect(createThenDone.actions?.map((item) => item.type)).toEqual(['create_task', 'done_task'])
    expect(listTasks().find((task) => task.title === '串联新建并勾选')?.status).toBe('done')

    const before = listTasks().length
    const reads = send('今天做了什么？这周专注了多久？')
    expect(reads.riskLevel).toBe('L0')
    expect(reads.actions).toBeUndefined()
    expect(listTasks().length).toBe(before)
  })

  it('checks off multiple tasks in one command without splitting on title conjunctions', () => {
    saveTasks(listTasks().filter((task) => !['研究ai机器人与mcp', '聊天页功能初步完成前端部分'].includes(task.title)))
    send('加个工作任务：研究ai机器人与mcp')
    send('加个工作任务：聊天页功能初步完成前端部分')
    const withYu = send('完成了 研究ai机器人与mcp与聊天页功能初步完成前端部分')
    expect(withYu.actions?.map((item) => item.type)).toEqual(['done_task', 'done_task'])
    expect(listTasks().find((task) => task.title === '研究ai机器人与mcp')?.status).toBe('done')
    expect(listTasks().find((task) => task.title === '聊天页功能初步完成前端部分')?.status).toBe('done')

    const repeat = send('完成了 研究ai机器人与mcp与聊天页功能初步完成前端部分')
    expect(repeat.actions).toBeUndefined()
    expect(repeat.content).toContain('已经完成')

    send('加个工作任务：任务甲A')
    send('加个工作任务：任务乙B')
    const withDunhao = send('勾选上 任务甲A、任务乙B')
    expect(withDunhao.actions?.map((item) => item.type)).toEqual(['done_task', 'done_task'])
    expect(listTasks().find((task) => task.title === '任务甲A')?.status).toBe('done')
    expect(listTasks().find((task) => task.title === '任务乙B')?.status).toBe('done')
  })

  it('operates on Today schedules like tasks (locate, check off, reschedule, carry)', () => {
    const today = todayKey()
    saveSchedules(listSchedules().filter((item) => item.date !== today))

    const created = send('加个日程：跑步；加个日程：散步')
    expect(created.actions?.map((item) => item.type)).toEqual(['create_schedule', 'create_schedule'])
    expect(listSchedules().filter((item) => item.date === today).map((item) => item.title)).toEqual(['跑步', '散步'])

    const located = send('今日安排第一项：跑步')
    expect(located.riskLevel).toBe('L0')
    expect(located.clarification).toBeUndefined()
    expect(located.content).toContain('1. 全天 跑步')

    const byOrdinal = send('把今日安排第一项勾了')
    expect(byOrdinal.actions?.map((item) => item.type)).toEqual(['done_schedule'])
    expect(listSchedules().find((item) => item.title === '跑步' && item.date === today)?.done).toBe(true)

    const byTitle = send('完成了今日安排的跑步、散步')
    expect(byTitle.actions?.map((item) => item.type)).toEqual(['done_schedule'])
    expect(listSchedules().find((item) => item.title === '散步' && item.date === today)?.done).toBe(true)

    const repeat = send('完成了今日安排的跑步、散步')
    expect(repeat.actions).toBeUndefined()
    expect(repeat.content).toContain('已经完成')

    const reschedule = send('把今日安排的跑步改到明天')
    expect(reschedule.riskLevel).toBe('L2')
    expect(reschedule.pendingAction?.preview).toContain('→')
    expect(send('确认执行').actions?.[0]?.label).toContain('已改期 · 跑步')

    const carried = send('加个日程：听歌。已完成。')
    expect(carried.actions?.map((item) => item.type)).toEqual(['create_schedule', 'done_schedule'])
    expect(listSchedules().find((item) => item.title === '听歌' && item.date === today)?.done).toBe(true)
  })
})
