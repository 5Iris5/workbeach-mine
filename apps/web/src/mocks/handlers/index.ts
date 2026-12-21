import { http, HttpResponse } from 'msw'
import {
  API_ENDPOINTS,
  LOCAL_USER_ID,
  OTHER_TOPIC_ID,
  OTHER_TOPIC_NAME,
  type AnnualGoal,
  type AnnualGoalBlock,
  type Anniversary,
  type FocusGoal,
  type FocusSession,
  type FocusSummary,
  type FocusTopic,
  type Habit,
  type HabitCheckIn,
  type HealthGoal,
  type LifeCard,
  type MoodEntry,
  type Note,
  type Schedule,
  type ScheduleCategory,
  type Task,
  type UserSettings,
} from '@workbeach/shared'
import {
  deleteAnniversary,
  deleteAnnualGoal,
  deleteLifeCard,
  deleteTask,
  listAnniversaries,
  listAnnualGoals,
  listFocusGoals,
  listFocusSessions,
  listFocusTopics,
  listHabitCheckIns,
  listHabits,
  listHealthGoals,
  listLifeCards,
  listMoodEntries,
  listNotes,
  listSchedules,
  listSettings,
  listTasks,
  saveAnniversaries,
  saveAnnualGoals,
  saveFocusGoals,
  saveFocusSessions,
  saveFocusTopics,
  saveHabitCheckIns,
  saveHabits,
  saveHealthGoals,
  saveLifeCards,
  saveMoodEntries,
  saveNotes,
  saveSchedules,
  saveSettings,
  saveTasks,
  todayKey,
} from '../db'
import {
  deriveCheckInSlots,
  formatDate,
  periodRange,
  streakDays,
  weekStartKey,
} from '../../lib/date'
import { chatHandlers } from './chat'

function param(request: Request, key: string): string | undefined {
  return new URL(request.url).searchParams.get(key) ?? undefined
}

function categoriesParam(request: Request, key: string): string[] | undefined {
  const value = param(request, key)
  if (!value) return undefined
  const values = value.split(',').map((item) => item.trim()).filter(Boolean)
  return values.length > 0 ? values : undefined
}

const nowIso = () => new Date().toISOString()
const newId = () => crypto.randomUUID()

function computeSummary(
  date: string,
  period: FocusSummary['period'],
  topicId?: string,
): FocusSummary {
  const { from, to } = periodRange(date, period)
  const all = listFocusSessions()
  const inPeriod = all.filter(
    (item) =>
      item.date >= from &&
      item.date <= to &&
      (!topicId || item.topicId === topicId),
  )
  const completed = inPeriod.filter((item) => item.status === 'completed')
  const totalMinutes = completed.reduce((sum, item) => sum + item.minutes, 0)

  const topicMap = new Map<string, { topicName: string; minutes: number; count: number }>()
  for (const item of completed) {
    const stat = topicMap.get(item.topicId) ?? {
      topicName: item.topicName,
      minutes: 0,
      count: 0,
    }
    stat.minutes += item.minutes
    stat.count += 1
    topicMap.set(item.topicId, stat)
  }

  const completedDates = [
    ...new Set(all.filter((item) => item.status === 'completed').map((item) => item.date)),
  ]
  const dayCompleted = all.filter(
    (item) => item.status === 'completed' && item.date === date,
  )

  return {
    date,
    period,
    from,
    to,
    totalMinutes,
    sessionCount: completed.length,
    abandonedCount: inPeriod.filter((item) => item.status === 'abandoned').length,
    byTopic: [...topicMap.entries()]
      .map(([id, stat]) => ({ topicId: id, ...stat }))
      .sort((a, b) => b.minutes - a.minutes),
    streakDays: streakDays(completedDates, date),
    checkInSlots: deriveCheckInSlots(dayCompleted.map((item) => item.startedAt)),
  }
}

export const handlers = [
  http.get(API_ENDPOINTS.tasks, ({ request }) => {
    const focusDate = param(request, 'focusDate')
    const status = param(request, 'status')
    const category = param(request, 'category')
    const categories = categoriesParam(request, 'categories')
    const from = param(request, 'from')
    const to = param(request, 'to')
    const cycle = param(request, 'cycle')

    let tasks = listTasks()
    if (focusDate) tasks = tasks.filter((task) => task.focusDate === focusDate)
    if (status) tasks = tasks.filter((task) => task.status === status)
    if (cycle) tasks = tasks.filter((task) => task.cycle === cycle)
    if (category) tasks = tasks.filter((task) => task.category === category)
    if (categories) {
      tasks = tasks.filter((task) => categories.includes(task.category ?? ''))
    }
    if (from) tasks = tasks.filter((task) => (task.focusDate ?? '') >= from)
    if (to) tasks = tasks.filter((task) => (task.focusDate ?? '') <= to)

    return HttpResponse.json(tasks)
  }),

  http.post(API_ENDPOINTS.tasks, async ({ request }) => {
    const payload = (await request.json()) as {
      title: string
      category?: Task['category']
      focusDate?: string
      cycle?: Task['cycle']
    }
    const now = nowIso()
    const task: Task = {
      id: newId(),
      title: payload.title,
      status: 'todo',
      category: payload.category ?? 'study',
      cycle: payload.cycle ?? 'day',
      focusDate: payload.focusDate,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveTasks([...listTasks(), task])
    return HttpResponse.json(task, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.tasks}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      status?: Task['status']
      cycle?: Task['cycle']
      focusDate?: string
    }
    const tasks = listTasks()
    const index = tasks.findIndex((task) => task.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const updated: Task = {
      ...tasks[index],
      status: payload.status ?? tasks[index].status,
      cycle: payload.cycle ?? tasks[index].cycle,
      focusDate: payload.focusDate ?? tasks[index].focusDate,
      updatedAt: nowIso(),
    }
    tasks[index] = updated
    saveTasks(tasks)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.tasks}/:id`, ({ params }) => {
    const id = String(params.id)
    const exists = listTasks().some((task) => task.id === id)
    if (!exists) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    deleteTask(id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.notes, ({ request }) => {
    const q = param(request, 'q')?.trim().toLowerCase()
    const tag = param(request, 'tag')?.trim()
    const date = param(request, 'date')
    const from = param(request, 'from')
    const to = param(request, 'to')
    const limit = Number(param(request, 'limit') ?? 0)
    let notes = listNotes().sort(
      (a, b) =>
        Number(b.pinned) - Number(a.pinned) ||
        b.createdAt.localeCompare(a.createdAt),
    )
    if (date || from || to) {
      notes = notes.filter((note) => {
        const day = formatDate(new Date(note.createdAt))
        if (date && day !== date) return false
        if (from && day < from) return false
        if (to && day > to) return false
        return true
      })
    }
    if (tag) notes = notes.filter((note) => (note.tags ?? []).includes(tag))
    if (q) {
      notes = notes.filter((note) =>
        [note.title ?? '', note.content, ...(note.tags ?? [])]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
    }
    if (limit > 0) notes = notes.slice(0, limit)
    return HttpResponse.json(notes)
  }),

  http.post(API_ENDPOINTS.notes, async ({ request }) => {
    const payload = (await request.json()) as {
      title?: string | null
      content?: string
      imageUrl?: string | null
      tags?: string[]
    }
    const content = payload.content?.trim()
    if (!content) {
      return HttpResponse.json({ message: '内容不能为空' }, { status: 400 })
    }
    const now = nowIso()
    const note: Note = {
      id: newId(),
      title: payload.title?.trim() || undefined,
      content,
      imageUrl: payload.imageUrl || undefined,
      tags: [...new Set((payload.tags ?? []).map((tag) => tag.trim()).filter(Boolean))],
      pinned: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveNotes([note, ...listNotes()])
    return HttpResponse.json(note, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.notes}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      title?: string | null
      content?: string
      imageUrl?: string | null
      tags?: string[]
      pinned?: boolean
    }
    const notes = listNotes()
    const index = notes.findIndex((note) => note.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const current = notes[index]
    const updated: Note = {
      ...current,
      title:
        payload.title === null
          ? undefined
          : payload.title !== undefined
            ? payload.title.trim() || undefined
            : current.title,
      content: payload.content?.trim() || current.content,
      imageUrl:
        payload.imageUrl === null
          ? undefined
          : payload.imageUrl !== undefined
            ? payload.imageUrl || undefined
            : current.imageUrl,
      tags:
        payload.tags !== undefined
          ? [...new Set(payload.tags.map((tag) => tag.trim()).filter(Boolean))]
          : current.tags,
      pinned: payload.pinned ?? current.pinned,
      updatedAt: nowIso(),
    }
    notes[index] = updated
    saveNotes(notes)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.notes}/:id`, ({ params }) => {
    saveNotes(listNotes().filter((note) => note.id !== params.id))
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.schedules, ({ request }) => {
    const date = param(request, 'date')
    const from = param(request, 'from')
    const to = param(request, 'to')
    const categories = categoriesParam(request, 'categories')
    let items = listSchedules()
    if (date) items = items.filter((item) => item.date === date)
    if (from) items = items.filter((item) => item.date >= from)
    if (to) items = items.filter((item) => item.date <= to)
    if (categories) {
      items = items.filter((item) => categories.includes(item.category ?? ''))
    }
    return HttpResponse.json(items)
  }),

  http.post(API_ENDPOINTS.schedules, async ({ request }) => {
    const payload = (await request.json()) as {
      title: string
      date: string
      startTime?: string
      endTime?: string
      allDay?: boolean
      category?: Schedule['category']
    }
    const now = nowIso()
    const item: Schedule = {
      id: newId(),
      title: payload.title,
      date: payload.date,
      startTime: payload.startTime,
      endTime: payload.endTime,
      allDay: payload.allDay,
      category: payload.category,
      done: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveSchedules([...listSchedules(), item])
    return HttpResponse.json(item, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.schedules}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      done?: boolean
      date?: string
      startTime?: string | null
      endTime?: string | null
      category?: ScheduleCategory | null
    }
    const items = listSchedules()
    const index = items.findIndex((item) => item.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const updated: Schedule = {
      ...items[index],
      done: payload.done ?? items[index].done,
      date: payload.date ?? items[index].date,
      startTime: payload.startTime === null ? undefined : payload.startTime ?? items[index].startTime,
      endTime: payload.endTime === null ? undefined : payload.endTime ?? items[index].endTime,
      category: payload.category === null ? undefined : payload.category ?? items[index].category,
      updatedAt: nowIso(),
    }
    items[index] = updated
    saveSchedules(items)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.schedules}/:id`, ({ params }) => {
    const id = String(params.id)
    const items = listSchedules()
    if (!items.some((item) => item.id === id)) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    saveSchedules(items.filter((item) => item.id !== id))
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.habits, ({ request }) => {
    // 不传 domain 时默认返回右栏每日习惯，避免健康页固定的 8 项混入
    const domain = param(request, 'domain') ?? 'daily'
    return HttpResponse.json(listHabits(domain as Habit['domain']))
  }),

  http.post(API_ENDPOINTS.habits, async ({ request }) => {
    const payload = (await request.json()) as { name: string; icon?: string }
    const now = nowIso()
    const habit: Habit = {
      id: newId(),
      name: payload.name,
      icon: payload.icon,
      sortOrder: listHabits('daily').length,
      domain: 'daily',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveHabits([...listHabits(), habit])
    return HttpResponse.json(habit, { status: 201 })
  }),

  http.get(API_ENDPOINTS.habitCheckIns, ({ request }) => {
    const date = param(request, 'date')
    const from = param(request, 'from')
    const to = param(request, 'to')
    let items = listHabitCheckIns()
    if (date) items = items.filter((item) => item.date === date)
    if (from) items = items.filter((item) => item.date >= from)
    if (to) items = items.filter((item) => item.date <= to)
    return HttpResponse.json(items)
  }),

  http.post(API_ENDPOINTS.habitCheckIns, async ({ request }) => {
    type CheckInPayload = {
      habitId: string
      date: string
      done: boolean
      checkedInAt?: string | null
      waterMl?: number | null
      selectedItems?: string[] | null
      weightKg?: number | null
      reason?: string | null
    }
    const payload = (await request.json()) as CheckInPayload
    const items = listHabitCheckIns()
    const index = items.findIndex(
      (item) => item.habitId === payload.habitId && item.date === payload.date,
    )
    const now = nowIso()
    const pick = <K extends keyof Omit<CheckInPayload, 'habitId' | 'date' | 'done'>>(
      key: K,
      current: HabitCheckIn[K],
    ): HabitCheckIn[K] => {
      const value = payload[key]
      if (value === undefined) return current
      return (value ?? undefined) as HabitCheckIn[K]
    }

    if (index >= 0) {
      const updated: HabitCheckIn = {
        ...items[index],
        done: payload.done,
        checkedInAt: pick('checkedInAt', items[index].checkedInAt),
        waterMl: pick('waterMl', items[index].waterMl),
        selectedItems: pick('selectedItems', items[index].selectedItems),
        weightKg: pick('weightKg', items[index].weightKg),
        reason: pick('reason', items[index].reason),
        updatedAt: now,
      }
      items[index] = updated
      saveHabitCheckIns(items)
      return HttpResponse.json(updated)
    }
    const record: HabitCheckIn = {
      id: newId(),
      habitId: payload.habitId,
      date: payload.date,
      done: payload.done,
      checkedInAt: pick('checkedInAt', undefined),
      waterMl: pick('waterMl', undefined),
      selectedItems: pick('selectedItems', undefined),
      weightKg: pick('weightKg', undefined),
      reason: pick('reason', undefined),
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveHabitCheckIns([...items, record])
    return HttpResponse.json(record, { status: 201 })
  }),

  http.get(API_ENDPOINTS.healthGoals, () => {
    const goals = listHealthGoals()
    return HttpResponse.json(goals[0] ?? null)
  }),

  http.patch(API_ENDPOINTS.healthGoals, async ({ request }) => {
    const payload = (await request.json()) as Partial<
      Pick<
        HealthGoal,
        | 'sleepTime'
        | 'wakeTime'
        | 'waterTargetMl'
        | 'startWeightKg'
        | 'targetWeightKg'
        | 'exerciseWeightKg'
      >
    >
    const goals = listHealthGoals()
    if (goals.length === 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const current = goals[0]
    const now = nowIso()
    const updated: HealthGoal = { ...current, updatedAt: now }
    if (payload.sleepTime !== undefined && payload.sleepTime !== current.sleepTime) {
      const week = weekStartKey()
      if (current.sleepTimeUpdatedWeek === week) {
        return HttpResponse.json(
          { message: '本周已修改过早睡目标，下周一可再修改' },
          { status: 409 },
        )
      }
      updated.sleepTime = payload.sleepTime
      updated.sleepTimeUpdatedWeek = week
    }
    if (payload.wakeTime !== undefined) updated.wakeTime = payload.wakeTime
    if (payload.waterTargetMl !== undefined) {
      updated.waterTargetMl = Math.max(0, Math.round(payload.waterTargetMl))
    }
    if (payload.startWeightKg !== undefined) updated.startWeightKg = payload.startWeightKg
    if (payload.targetWeightKg !== undefined) updated.targetWeightKg = payload.targetWeightKg
    if (payload.exerciseWeightKg !== undefined) {
      updated.exerciseWeightKg = payload.exerciseWeightKg
    }
    saveHealthGoals([updated, ...goals.slice(1)])
    return HttpResponse.json(updated)
  }),

  http.get(API_ENDPOINTS.settings, () => {
    const settings = listSettings()
    return HttpResponse.json(
      settings[0] ?? {
        id: 'default',
        offWorkTime: '18:00',
        userId: LOCAL_USER_ID,
        createdAt: nowIso(),
        updatedAt: nowIso(),
      },
    )
  }),

  http.patch(API_ENDPOINTS.settings, async ({ request }) => {
    const payload = (await request.json()) as { offWorkTime: string }
    const settings = listSettings()
    if (settings.length === 0) {
      const created: UserSettings = {
        id: newId(),
        offWorkTime: payload.offWorkTime,
        createdAt: nowIso(),
        updatedAt: nowIso(),
        userId: LOCAL_USER_ID,
      }
      saveSettings([created])
      return HttpResponse.json(created)
    }
    const first = settings[0]
    const updated: UserSettings = {
      ...first,
      offWorkTime: payload.offWorkTime,
      updatedAt: nowIso(),
    }
    saveSettings([updated, ...settings.slice(1)])
    return HttpResponse.json(updated)
  }),

  http.get(API_ENDPOINTS.moods, ({ request }) => {
    const date = param(request, 'date')
    if (!date || !/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return HttpResponse.json(
        { message: 'date 必须为 YYYY-MM-DD' },
        { status: 400 },
      )
    }
    const entry = listMoodEntries().find((item) => item.date === date)
    return HttpResponse.json(entry ?? null)
  }),

  http.put(`${API_ENDPOINTS.moods}/:date`, async ({ request, params }) => {
    const date = String(params.date)
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
      return HttpResponse.json(
        { message: 'date 必须为 YYYY-MM-DD' },
        { status: 400 },
      )
    }
    const payload = (await request.json()) as { mood?: MoodEntry['mood'] }
    const allowed: MoodEntry['mood'][] = ['worried', 'frown', 'meh', 'laugh']
    if (!payload.mood || !allowed.includes(payload.mood)) {
      return HttpResponse.json({ message: '无效的心情' }, { status: 400 })
    }

    const entries = listMoodEntries()
    const index = entries.findIndex((item) => item.date === date)
    const now = nowIso()
    const entry: MoodEntry = {
      id: index >= 0 ? entries[index].id : newId(),
      date,
      mood: payload.mood,
      createdAt: index >= 0 ? entries[index].createdAt : now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    if (index >= 0) entries[index] = entry
    else entries.push(entry)
    saveMoodEntries(entries)
    return HttpResponse.json(entry)
  }),

  http.get(API_ENDPOINTS.focusSessions, ({ request }) => {
    const from = param(request, 'from')
    const to = param(request, 'to')
    const status = param(request, 'status')
    const topicId = param(request, 'topicId')
    const page = Math.max(1, Number(param(request, 'page') ?? 1) || 1)
    const pageSize = Math.max(1, Number(param(request, 'pageSize') ?? 20) || 20)

    let items = listFocusSessions()
    if (from) items = items.filter((item) => item.date >= from)
    if (to) items = items.filter((item) => item.date <= to)
    if (status) items = items.filter((item) => item.status === status)
    if (topicId) items = items.filter((item) => item.topicId === topicId)
    items = [...items].sort((a, b) => b.startedAt.localeCompare(a.startedAt))

    const total = items.length
    const start = (page - 1) * pageSize
    return HttpResponse.json({
      items: items.slice(start, start + pageSize),
      total,
      page,
      pageSize,
    })
  }),

  http.post(API_ENDPOINTS.focusSessions, async ({ request }) => {
    const payload = (await request.json()) as {
      topicId: string
      durationMinutes: number
      durationMode: FocusSession['durationMode']
      startedAt: string
      endedAt: string
      taskId?: string
      status?: FocusSession['status']
    }
    const status = payload.status ?? 'completed'
    const started = new Date(payload.startedAt)
    const ended = new Date(payload.endedAt)
    const durationMinutes = Math.max(1, Math.round(payload.durationMinutes))
    const elapsedMinutes = Math.max(
      0,
      Math.round((ended.getTime() - started.getTime()) / 60_000),
    )
    const topic = listFocusTopics().find((item) => item.id === payload.topicId)
    const now = nowIso()
    const session: FocusSession = {
      id: newId(),
      minutes: status === 'completed' ? durationMinutes : 0,
      elapsedMinutes,
      date: formatDate(started),
      topicId: topic ? payload.topicId : OTHER_TOPIC_ID,
      topicName: topic?.name ?? OTHER_TOPIC_NAME,
      durationMinutes,
      durationMode: payload.durationMode ?? 'default',
      status,
      startedAt: payload.startedAt,
      endedAt: payload.endedAt,
      taskId: payload.taskId,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveFocusSessions([...listFocusSessions(), session])
    return HttpResponse.json(session, { status: 201 })
  }),

  http.get(`${API_ENDPOINTS.focusSessions}/summary`, ({ request }) => {
    const date = param(request, 'date') ?? todayKey()
    const period = (param(request, 'period') ?? 'day') as FocusSummary['period']
    const topicId = param(request, 'topicId')
    return HttpResponse.json(computeSummary(date, period, topicId))
  }),

  http.get(API_ENDPOINTS.focusGoals, ({ request }) => {
    const date = param(request, 'date')
    const goals = listFocusGoals()
    if (!date) return HttpResponse.json(goals)
    return HttpResponse.json(goals.find((goal) => goal.date === date) ?? null)
  }),

  http.put(`${API_ENDPOINTS.focusGoals}/:date`, async ({ request, params }) => {
    const payload = (await request.json()) as { targetMinutes: number }
    const date = String(params.date)
    const goals = listFocusGoals()
    const index = goals.findIndex((goal) => goal.date === date)
    const now = nowIso()
    const goal: FocusGoal = {
      id: index >= 0 ? goals[index].id : newId(),
      date,
      targetMinutes: Math.max(0, Math.round(payload.targetMinutes)),
      createdAt: index >= 0 ? goals[index].createdAt : now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    if (index >= 0) goals[index] = goal
    else goals.push(goal)
    saveFocusGoals(goals)
    return HttpResponse.json(goal)
  }),

  http.get(API_ENDPOINTS.focusTopics, () => {
    const topics = listFocusTopics().sort((a, b) => a.sortOrder - b.sortOrder)
    return HttpResponse.json(topics)
  }),

  http.post(API_ENDPOINTS.focusTopics, async ({ request }) => {
    const payload = (await request.json()) as {
      name: string
      color?: string
      sortOrder?: number
    }
    const topics = listFocusTopics()
    const now = nowIso()
    const topic: FocusTopic = {
      id: newId(),
      name: payload.name.trim(),
      color: payload.color,
      sortOrder: payload.sortOrder ?? topics.length,
      builtIn: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveFocusTopics([...topics, topic])
    return HttpResponse.json(topic, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.focusTopics}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      name?: string
      color?: string
      sortOrder?: number
    }
    const topics = listFocusTopics()
    const index = topics.findIndex((topic) => topic.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const current = topics[index]
    const updated: FocusTopic = {
      ...current,
      name: payload.name?.trim() ?? current.name,
      color: payload.color ?? current.color,
      sortOrder: payload.sortOrder ?? current.sortOrder,
      updatedAt: nowIso(),
    }
    topics[index] = updated
    saveFocusTopics(topics)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.focusTopics}/:id`, ({ params }) => {
    const id = String(params.id)
    const topics = listFocusTopics()
    const target = topics.find((topic) => topic.id === id)
    if (!target) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    if (target.builtIn) {
      return HttpResponse.json(
        { message: 'built-in topic cannot be deleted' },
        { status: 400 },
      )
    }

    // 真删除：主题移除，其名下所有专注记录归纳到固定「其他」主题
    const other = topics.find((topic) => topic.id === OTHER_TOPIC_ID)
    const fallbackName = other?.name ?? OTHER_TOPIC_NAME
    const now = nowIso()
    const sessions = listFocusSessions().map((session) =>
      session.topicId === id
        ? { ...session, topicId: OTHER_TOPIC_ID, topicName: fallbackName, updatedAt: now }
        : session,
    )
    saveFocusSessions(sessions)
    saveFocusTopics(topics.filter((topic) => topic.id !== id))
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.lifeCards, ({ request }) => {
    const q = param(request, 'q')?.trim().toLowerCase()
    const tag = param(request, 'tag')?.trim()
    const date = param(request, 'date')
    const from = param(request, 'from')
    const to = param(request, 'to')
    const limit = Number(param(request, 'limit') ?? 0)

    let items = listLifeCards().sort(
      (a, b) => b.date.localeCompare(a.date) || b.createdAt.localeCompare(a.createdAt),
    )
    if (date) items = items.filter((item) => item.date === date)
    if (from) items = items.filter((item) => item.date >= from)
    if (to) items = items.filter((item) => item.date <= to)
    if (tag) items = items.filter((item) => item.tags.includes(tag))
    if (q) {
      items = items.filter((item) =>
        [item.title, item.content.replace(/<[^>]*>/g, ''), ...item.tags]
          .join(' ')
          .toLowerCase()
          .includes(q),
      )
    }
    if (limit > 0) items = items.slice(0, limit)
    return HttpResponse.json(items)
  }),

  http.get(`${API_ENDPOINTS.lifeCards}/:id`, ({ params }) => {
    const card = listLifeCards().find((item) => item.id === params.id)
    if (!card) return HttpResponse.json({ message: 'not found' }, { status: 404 })
    return HttpResponse.json(card)
  }),

  http.post(API_ENDPOINTS.lifeCards, async ({ request }) => {
    const payload = (await request.json()) as {
      title?: string
      date?: string
      imageUrl?: string | null
      tags?: string[]
      content?: string
    }
    const title = payload.title?.trim()
    if (!title) {
      return HttpResponse.json({ message: '标题不能为空' }, { status: 400 })
    }
    const now = nowIso()
    const card: LifeCard = {
      id: newId(),
      title,
      date: payload.date || todayKey(),
      imageUrl: payload.imageUrl ?? undefined,
      tags: [...new Set((payload.tags ?? []).map((tag) => tag.trim()).filter(Boolean))],
      content: payload.content ?? '',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveLifeCards([card, ...listLifeCards()])
    return HttpResponse.json(card, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.lifeCards}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      title?: string
      date?: string
      imageUrl?: string | null
      tags?: string[]
      content?: string
    }
    const items = listLifeCards()
    const index = items.findIndex((item) => item.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const current = items[index]
    const updated: LifeCard = {
      ...current,
      title: payload.title?.trim() || current.title,
      date: payload.date || current.date,
      imageUrl:
        payload.imageUrl === null
          ? undefined
          : payload.imageUrl !== undefined
            ? payload.imageUrl
            : current.imageUrl,
      tags:
        payload.tags !== undefined
          ? [...new Set(payload.tags.map((tag) => tag.trim()).filter(Boolean))]
          : current.tags,
      content: payload.content ?? current.content,
      updatedAt: nowIso(),
    }
    items[index] = updated
    saveLifeCards(items)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.lifeCards}/:id`, ({ params }) => {
    const id = String(params.id)
    if (!listLifeCards().some((item) => item.id === id)) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    deleteLifeCard(id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.annualGoals, ({ request }) => {
    const year = param(request, 'year')
    let items = listAnnualGoals().sort(
      (a, b) => a.createdAt.localeCompare(b.createdAt),
    )
    if (year) items = items.filter((item) => item.year === Number(year))
    return HttpResponse.json(items)
  }),

  /** 每年一份清单文档：已存在则覆盖内容，避免同年份重复文档 */
  http.post(API_ENDPOINTS.annualGoals, async ({ request }) => {
    const payload = (await request.json()) as {
      year?: number
      blocks?: AnnualGoalBlock[]
    }
    const year = payload.year ?? new Date().getFullYear()
    const blocks = payload.blocks ?? []
    const items = listAnnualGoals()
    const existing = items.find((item) => item.year === year)
    if (existing) {
      const updated: AnnualGoal = { ...existing, blocks, updatedAt: nowIso() }
      items[items.indexOf(existing)] = updated
      saveAnnualGoals(items)
      return HttpResponse.json(updated)
    }
    const now = nowIso()
    const goal: AnnualGoal = {
      id: newId(),
      year,
      blocks,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveAnnualGoals([goal, ...items])
    return HttpResponse.json(goal, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.annualGoals}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as { blocks?: AnnualGoalBlock[] }
    const items = listAnnualGoals()
    const index = items.findIndex((item) => item.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const updated: AnnualGoal = {
      ...items[index],
      blocks: payload.blocks ?? items[index].blocks,
      updatedAt: nowIso(),
    }
    items[index] = updated
    saveAnnualGoals(items)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.annualGoals}/:id`, ({ params }) => {
    const id = String(params.id)
    if (!listAnnualGoals().some((item) => item.id === id)) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    deleteAnnualGoal(id)
    return new HttpResponse(null, { status: 204 })
  }),

  http.get(API_ENDPOINTS.anniversaries, () => {
    return HttpResponse.json(
      listAnniversaries().sort((a, b) => a.date.localeCompare(b.date)),
    )
  }),

  http.post(API_ENDPOINTS.anniversaries, async ({ request }) => {
    const payload = (await request.json()) as {
      title?: string
      date?: string
      repeatYearly?: boolean
      note?: string
    }
    const title = payload.title?.trim()
    if (!title || !payload.date) {
      return HttpResponse.json({ message: '名称与日期不能为空' }, { status: 400 })
    }
    const now = nowIso()
    const item: Anniversary = {
      id: newId(),
      title,
      date: payload.date,
      repeatYearly: payload.repeatYearly ?? false,
      note: payload.note?.trim() || undefined,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    }
    saveAnniversaries([item, ...listAnniversaries()])
    return HttpResponse.json(item, { status: 201 })
  }),

  http.patch(`${API_ENDPOINTS.anniversaries}/:id`, async ({ request, params }) => {
    const payload = (await request.json()) as {
      title?: string
      date?: string
      repeatYearly?: boolean
      note?: string | null
    }
    const items = listAnniversaries()
    const index = items.findIndex((item) => item.id === params.id)
    if (index < 0) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    const current = items[index]
    const updated: Anniversary = {
      ...current,
      title: payload.title?.trim() || current.title,
      date: payload.date || current.date,
      repeatYearly: payload.repeatYearly ?? current.repeatYearly,
      note:
        payload.note === null
          ? undefined
          : payload.note !== undefined
            ? payload.note.trim() || undefined
            : current.note,
      updatedAt: nowIso(),
    }
    items[index] = updated
    saveAnniversaries(items)
    return HttpResponse.json(updated)
  }),

  http.delete(`${API_ENDPOINTS.anniversaries}/:id`, ({ params }) => {
    const id = String(params.id)
    if (!listAnniversaries().some((item) => item.id === id)) {
      return HttpResponse.json({ message: 'not found' }, { status: 404 })
    }
    deleteAnniversary(id)
    return new HttpResponse(null, { status: 204 })
  }),

  ...chatHandlers,
]
