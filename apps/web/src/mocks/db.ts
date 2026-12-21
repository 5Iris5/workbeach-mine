import {
  HEALTH_HABITS,
  HEALTH_SLEEP_GOAL_DEFAULT,
  HEALTH_WAKE_TIME_DEFAULT,
  HEALTH_WATER_TARGET_DEFAULT,
  LOCAL_USER_ID,
  OTHER_TOPIC_ID,
  OTHER_TOPIC_NAME,
  type AnnualGoal,
  type AnnualGoalBlock,
  type Anniversary,
  type AutomationRun,
  type AutomationTask,
  type ChatMessage,
  type ChatSession,
  type FocusGoal,
  type FocusSession,
  type FocusTopic,
  type Habit,
  type HabitCheckIn,
  type HabitDomain,
  type HealthGoal,
  type LifeCard,
  type MoodEntry,
  type Note,
  type PendingAction,
  type Schedule,
  type Task,
  type UserSettings,
} from '@workbeach/shared'
import { readJson, writeJson } from '../lib/storage'

const KEYS = {
  tasks: 'workbeach.tasks',
  notes: 'workbeach.notes',
  schedules: 'workbeach.schedules',
  habits: 'workbeach.habits',
  habitCheckIns: 'workbeach.habit-check-ins',
  healthGoals: 'workbeach.health-goals',
  settings: 'workbeach.settings',
  moods: 'workbeach.moods',
  focusSessions: 'workbeach.focus-sessions',
  focusGoals: 'workbeach.focus-goals',
  focusTopics: 'workbeach.focus-topics',
  lifeCards: 'workbeach.life-cards',
  annualGoals: 'workbeach.annual-goals',
  anniversaries: 'workbeach.anniversaries',
  chatSessions: 'workbeach.chat-sessions',
  chatMessages: 'workbeach.chat-messages',
  pendingActions: 'workbeach.chat-pending-actions',
  automationTasks: 'workbeach.automation-tasks',
  automationRuns: 'workbeach.automation-runs',
} as const

const LIFE_CARDS_INIT_KEY = 'workbeach.life-cards-initialized'

const FOCUS_SESSION_MIGRATION_KEY = 'workbeach.focus-session-v2'
const FOCUS_TOPIC_MIGRATION_KEY = 'workbeach.focus-topic-other-v1'
const FOCUS_TOPIC_DEFAULTS_V2_KEY = 'workbeach.focus-topic-defaults-v2'
const SEEDED_TOPIC_NAMES = [
  '论文阅读',
  '数据分析',
  '论文写作',
  '编程练习',
  '课程复习',
  '自由学习',
]

export function todayKey(date = new Date()): string {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function offsetDate(offset: number): string {
  const date = new Date()
  date.setDate(date.getDate() + offset)
  return todayKey(date)
}

let seeded = false

const MIGRATION_KEY = 'workbeach.today-layout-v2'

function seedCheckIn(habitId: string | undefined, date: string): HabitCheckIn[] {
  if (!habitId) return []
  const now = new Date().toISOString()
  return [
    {
      id: crypto.randomUUID(),
      habitId,
      date,
      done: true,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
}

function seedDaySchedules(date: string): Schedule[] {
  const now = new Date().toISOString()
  return [
    {
      id: crypto.randomUUID(),
      title: '晚饭后散步',
      date,
      startTime: '19:00',
      category: 'health',
      done: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      title: '整理生活空间',
      date,
      startTime: '20:30',
      category: 'life',
      done: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
}

function defaultLifeCards(now: string): LifeCard[] {
  return [
    {
      id: crypto.randomUUID(),
      title: '窗边的午后',
      date: todayKey(),
      imageUrl: '/life-cover-1.svg',
      tags: ['日常', '随手记'],
      content:
        '<h2>慢下来的一个小时</h2><p>阳光落在书桌的一角，泡了一杯热茶，把手机反扣在桌上。什么也不赶，只是坐着发了会儿呆。</p><blockquote><p>生活不总是要被填满，留白也是一部分。</p></blockquote><p>后来顺手整理了窗台上的两盆绿植，给叶子擦了擦灰。</p>',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      title: '周末去逛了旧书店',
      date: offsetDate(-1),
      imageUrl: '/life-cover-2.svg',
      tags: ['散步', '城市'],
      content:
        '<p>街角那家旧书店开门很晚，推门进去全是纸张和木头的味道。老板在柜台后慢慢整理一摞旧杂志，没有催人。</p><ul><li>翻到一本夹着干花的诗集</li><li>买了两张明信片，准备寄给朋友</li></ul><p>走出去的时候天刚好放晴，顺路绕河堤走了一圈。</p>',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      title: '给房间换了一束花',
      date: offsetDate(-3),
      imageUrl: '/life-cover-3.svg',
      tags: ['生活', '家居'],
      content:
        '<p>路过花店挑了一小束洋甘菊，回家剪掉茎底，换进玻璃瓶里。屋里一下子亮了些。</p><p>顺带把桌面也收拾干净，丢掉攒了几天的旧票据。</p>',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      title: '最近在读的一本小书',
      date: offsetDate(-6),
      tags: ['阅读', '摘录'],
      content:
        '<p>这本书写得很轻，适合睡前读两页。摘下喜欢的一句：</p><blockquote><p>把注意力放回眼前具体的小事，日子会变得可触摸一些。</p></blockquote><p>打算读完再写一篇短一点的读书笔记。</p>',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
}

/** 读取口幂等自愈：老数据路径首次访问也能拿到示例，删空后不会复活 */
function ensureLifeCardDefaults(): void {
  if (window.localStorage.getItem(LIFE_CARDS_INIT_KEY)) return
  window.localStorage.setItem(LIFE_CARDS_INIT_KEY, '1')
  const existing = readJson<LifeCard[]>(KEYS.lifeCards, [])
  if (existing.some((card) => card.userId === LOCAL_USER_ID)) return
  writeJson(KEYS.lifeCards, [...existing, ...defaultLifeCards(new Date().toISOString())])
}

type StoredFocusSession = Omit<
  FocusSession,
  | 'elapsedMinutes'
  | 'topicId'
  | 'topicName'
  | 'durationMinutes'
  | 'durationMode'
  | 'status'
  | 'startedAt'
  | 'endedAt'
> &
  Partial<
    Pick<
      FocusSession,
      | 'elapsedMinutes'
      | 'topicId'
      | 'topicName'
      | 'durationMinutes'
      | 'durationMode'
      | 'status'
      | 'startedAt'
      | 'endedAt'
    >
  >

function normalizeFocusSession(session: StoredFocusSession): FocusSession {
  const startedAt = session.startedAt ?? `${session.date}T09:00:00.000Z`
  const endedAt =
    session.endedAt ??
    new Date(new Date(startedAt).getTime() + session.minutes * 60_000).toISOString()
  return {
    ...session,
    elapsedMinutes: session.elapsedMinutes ?? session.minutes,
    topicId: session.topicId ?? 'legacy',
    topicName: session.topicName ?? '未分类',
    durationMinutes: session.durationMinutes ?? session.minutes,
    durationMode: session.durationMode ?? 'default',
    status: session.status ?? 'completed',
    startedAt,
    endedAt,
  }
}

/** 老 FocusSession 缺字段补默认，历史分钟数保留；一次性写回 */
function migrateFocusSessions(): void {
  if (window.localStorage.getItem(FOCUS_SESSION_MIGRATION_KEY)) return
  const stored = readJson<StoredFocusSession[]>(KEYS.focusSessions, [])
  if (stored.length === 0) {
    window.localStorage.setItem(FOCUS_SESSION_MIGRATION_KEY, '1')
    return
  }
  const migrated = stored.map(normalizeFocusSession)
  writeJson(KEYS.focusSessions, migrated)
  window.localStorage.setItem(FOCUS_SESSION_MIGRATION_KEY, '1')
}

/** 默认学习主题只有固定不可删的「其他」，其余主题一律由用户自行新增 */
function defaultFocusTopics(now = new Date().toISOString()): FocusTopic[] {
  return [
    {
      id: OTHER_TOPIC_ID,
      name: OTHER_TOPIC_NAME,
      sortOrder: 99,
      builtIn: true,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
}

/**
 * 幂等自愈：空库只补「其他」；非空时保证「其他」存在且不可删，其余自定义主题一律不动。
 * 老数据路径（已有 tasks）不会走完整 seed，仅靠迁移逻辑，迁移标记一旦打过便不再执行，
 * 因此需要在每次读取时兜底，否则「其他」会永久消失。
 */
function ensureFocusTopicDefaults(items: FocusTopic[]): FocusTopic[] {
  if (items.length === 0) return defaultFocusTopics()
  const cleaned = items.map((topic) =>
    topic.id === OTHER_TOPIC_ID && !topic.builtIn ? { ...topic, builtIn: true } : topic,
  )
  if (!cleaned.some((topic) => topic.id === OTHER_TOPIC_ID)) {
    cleaned.push(defaultFocusTopics()[0])
  }
  return cleaned
}

/** 老主题数据迁移：去掉 active 停用语义、补固定「其他」主题、老内置主题改为可删除 */
function migrateFocusTopics(): void {
  if (window.localStorage.getItem(FOCUS_TOPIC_MIGRATION_KEY)) return
  const stored = readJson<FocusTopic[]>(KEYS.focusTopics, [])
  if (stored.length === 0) {
    window.localStorage.setItem(FOCUS_TOPIC_MIGRATION_KEY, '1')
    return
  }
  // 老的内置主题（除「其他」）改为可删除，并补固定「其他」主题
  const cleaned = stored.map((topic) => ({ ...topic, builtIn: false }))
  writeJson(KEYS.focusTopics, ensureFocusTopicDefaults(cleaned))
  window.localStorage.setItem(FOCUS_TOPIC_MIGRATION_KEY, '1')
}

/**
 * 一次性回滚：早期版本会在空库补齐 6 个示例主题，现口径改为只有「其他」。
 * 仅当列表恰好是「6 个示例 + 其他」时清成只剩「其他」，避免误删用户自建主题。
 */
function removeSeededDefaultTopics(): void {
  if (window.localStorage.getItem(FOCUS_TOPIC_DEFAULTS_V2_KEY)) return
  window.localStorage.setItem(FOCUS_TOPIC_DEFAULTS_V2_KEY, '1')
  const stored = readJson<FocusTopic[]>(KEYS.focusTopics, [])
  const other = stored.find((topic) => topic.id === OTHER_TOPIC_ID)
  const names = stored.map((topic) => topic.name)
  if (
    !other ||
    stored.length !== SEEDED_TOPIC_NAMES.length + 1 ||
    !SEEDED_TOPIC_NAMES.every((name) => names.includes(name))
  ) {
    return
  }
  writeJson(KEYS.focusTopics, [{ ...other, builtIn: true }])
}

/** 健康页固定 8 项习惯（domain=health，与右栏每日习惯分开） */
function defaultHealthHabits(now = new Date().toISOString()): Habit[] {
  return HEALTH_HABITS.map((item, index) => ({
    id: item.id,
    name: item.name,
    icon: item.icon,
    sortOrder: 100 + index,
    domain: 'health',
    createdAt: now,
    updatedAt: now,
    userId: LOCAL_USER_ID,
  }))
}

function defaultHealthGoal(now = new Date().toISOString()): HealthGoal {
  return {
    id: crypto.randomUUID(),
    sleepTime: HEALTH_SLEEP_GOAL_DEFAULT,
    wakeTime: HEALTH_WAKE_TIME_DEFAULT,
    waterTargetMl: HEALTH_WATER_TARGET_DEFAULT,
    startWeightKg: null,
    targetWeightKg: null,
    exerciseWeightKg: null,
    createdAt: now,
    updatedAt: now,
    userId: LOCAL_USER_ID,
  }
}

/**
 * 幂源自愈：保证 8 项固定健康习惯与默认健康目标始终存在。
 * 老数据路径（已有 tasks）不跑完整 seed，必须在读取口兜底。
 */
function ensureHealthDefaults(): void {
  const now = new Date().toISOString()
  const habits = readJson<Habit[]>(KEYS.habits, [])
  const byId = new Map(habits.map((habit) => [habit.id, habit]))
  let habitsChanged = false
  for (const def of defaultHealthHabits(now)) {
    const existing = byId.get(def.id)
    if (!existing) {
      byId.set(def.id, def)
      habitsChanged = true
    } else if (
      existing.domain !== 'health' ||
      existing.name !== def.name ||
      existing.sortOrder !== def.sortOrder
    ) {
      byId.set(def.id, {
        ...existing,
        domain: 'health',
        name: def.name,
        icon: def.icon,
        sortOrder: def.sortOrder,
      })
      habitsChanged = true
    }
  }
  if (habitsChanged) writeJson(KEYS.habits, [...byId.values()])

  const goals = readJson<HealthGoal[]>(KEYS.healthGoals, [])
  if (!goals.some((goal) => goal.userId === LOCAL_USER_ID)) {
    writeJson(KEYS.healthGoals, [...goals, defaultHealthGoal(now)])
  }
}

function migrateExistingStorage(): void {
  removeSeededDefaultTopics()
  migrateFocusTopics()
  migrateFocusSessions()
  if (window.localStorage.getItem(MIGRATION_KEY)) return
  window.localStorage.setItem(MIGRATION_KEY, '1')

  const today = todayKey()
  const schedules = listForUser<Schedule>(KEYS.schedules)
  const hasDayItems = schedules.some(
    (item) =>
      item.date === today &&
      (item.category === 'health' || item.category === 'life'),
  )
  if (!hasDayItems) {
    saveSchedules([...schedules, ...seedDaySchedules(today)])
  }

  const checkIns = listForUser<HabitCheckIn>(KEYS.habitCheckIns)
  const hasTodayCheckIn = checkIns.some((item) => item.date === today)
  if (!hasTodayCheckIn) {
    const habits = listForUser<Habit>(KEYS.habits).filter(
      (habit) => (habit.domain ?? 'daily') !== 'health',
    )
    saveHabitCheckIns([
      ...checkIns,
      ...seedCheckIn(
        habits.sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0))[0]?.id,
        today,
      ),
    ])
  }
}

function ensureSeeded(): void {
  if (seeded) return
  seeded = true
  if (window.localStorage.getItem(KEYS.tasks)) {
    migrateExistingStorage()
    ensureHealthDefaults()
    ensureLifeCardDefaults()
    return
  }
  const today = todayKey()
  const now = new Date().toISOString()

  const tasks: Task[] = [
    {
      id: crypto.randomUUID(),
      title: '整理本周项目重点',
      status: 'todo',
      category: 'work',
      cycle: 'day',
      focusDate: today,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      title: '阅读 20 页专业书',
      status: 'todo',
      category: 'study',
      cycle: 'day',
      focusDate: today,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
  const schedules: Schedule[] = [
    ...seedDaySchedules(today),
    {
      id: crypto.randomUUID(),
      title: '周计划回顾',
      date: offsetDate(2),
      allDay: true,
      category: 'life',
      done: false,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
  const habits: Habit[] = [
    {
      id: crypto.randomUUID(),
      name: '喝水 8 杯',
      icon: 'water',
      sortOrder: 0,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
    {
      id: crypto.randomUUID(),
      name: '阅读 20 分钟',
      icon: 'book',
      sortOrder: 1,
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]
  const settings: UserSettings[] = [
    {
      id: crypto.randomUUID(),
      offWorkTime: '18:00',
      createdAt: now,
      updatedAt: now,
      userId: LOCAL_USER_ID,
    },
  ]

  writeJson(KEYS.tasks, tasks)
  writeJson(KEYS.notes, [])
  writeJson(KEYS.schedules, schedules)
  writeJson(KEYS.habits, habits)
  writeJson(KEYS.habitCheckIns, seedCheckIn(habits[0]?.id, today))
  writeJson(KEYS.settings, settings)
  writeJson(KEYS.moods, [])
  writeJson(KEYS.focusSessions, [])
  writeJson(KEYS.focusGoals, [])
  writeJson(KEYS.focusTopics, defaultFocusTopics(now))
  ensureHealthDefaults()
  ensureLifeCardDefaults()
}

function listForUser<T extends { userId: string }>(key: string): T[] {
  ensureSeeded()
  return readJson<T[]>(key, []).filter((item) => item.userId === LOCAL_USER_ID)
}

function saveAll<T extends { userId: string }>(key: string, items: T[]): void {
  writeJson(key, items)
}

export function listTasks(): Task[] {
  return listForUser<Task>(KEYS.tasks).map((task) => ({
    ...task,
    category: task.category ?? 'study',
    cycle: task.cycle ?? 'day',
  }))
}

export function saveTasks(tasks: Task[]): void {
  saveAll(KEYS.tasks, tasks)
}

export function deleteTask(id: string): void {
  saveTasks(listTasks().filter((task) => task.id !== id))
}

export function listNotes(): Note[] {
  return listForUser<Note>(KEYS.notes).map((note) => ({
    ...note,
    pinned: note.pinned ?? false,
    tags: note.tags ?? [],
    imageUrl: note.imageUrl ?? '',
  }))
}

/** 写回时保留其他用户数据，确保 userId 隔离 */
export function saveNotes(notes: Note[]): void {
  const others = readJson<Note[]>(KEYS.notes, []).filter(
    (note) => note.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.notes, [...others, ...notes])
}

export function listSchedules(): Schedule[] {
  return listForUser<Schedule>(KEYS.schedules).map((item) => ({
    ...item,
    done: item.done ?? false,
  }))
}

export function saveSchedules(items: Schedule[]): void {
  saveAll(KEYS.schedules, items)
}

export function listHabits(domain?: HabitDomain): Habit[] {
  ensureSeeded()
  ensureHealthDefaults()
  const items = listForUser<Habit>(KEYS.habits).map((habit) => ({
    ...habit,
    domain: habit.domain ?? 'daily',
  }))
  return domain ? items.filter((habit) => habit.domain === domain) : items
}

export function saveHabits(items: Habit[]): void {
  saveAll(KEYS.habits, items)
}

export function listHabitCheckIns(): HabitCheckIn[] {
  ensureSeeded()
  ensureHealthDefaults()
  return listForUser<HabitCheckIn>(KEYS.habitCheckIns)
}

export function saveHabitCheckIns(items: HabitCheckIn[]): void {
  saveAll(KEYS.habitCheckIns, items)
}

export function listHealthGoals(): HealthGoal[] {
  ensureSeeded()
  ensureHealthDefaults()
  return listForUser<HealthGoal>(KEYS.healthGoals)
}

export function saveHealthGoals(items: HealthGoal[]): void {
  saveAll(KEYS.healthGoals, items)
}

export function listSettings(): UserSettings[] {
  return listForUser<UserSettings>(KEYS.settings)
}

export function saveSettings(items: UserSettings[]): void {
  saveAll(KEYS.settings, items)
}

export function listMoodEntries(): MoodEntry[] {
  return listForUser<MoodEntry>(KEYS.moods)
}

/** 写回时保留其他用户数据，确保 userId 隔离 */
export function saveMoodEntries(items: MoodEntry[]): void {
  const others = readJson<MoodEntry[]>(KEYS.moods, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.moods, [...others, ...items])
}

export function listFocusSessions(): FocusSession[] {
  migrateFocusSessions()
  return listForUser<FocusSession>(KEYS.focusSessions).map(normalizeFocusSession)
}

export function saveFocusSessions(items: FocusSession[]): void {
  migrateFocusSessions()
  saveAll(KEYS.focusSessions, items)
}

export function listFocusGoals(): FocusGoal[] {
  ensureSeeded()
  return listForUser<FocusGoal>(KEYS.focusGoals)
}

export function saveFocusGoals(items: FocusGoal[]): void {
  saveAll(KEYS.focusGoals, items)
}

export function listFocusTopics(): FocusTopic[] {
  ensureSeeded()
  const items = listForUser<FocusTopic>(KEYS.focusTopics)
  const ensured = ensureFocusTopicDefaults(items)
  if (ensured.length !== items.length || ensured.some((topic, index) => topic !== items[index])) {
    const others = readJson<FocusTopic[]>(KEYS.focusTopics, []).filter(
      (topic) => topic.userId !== LOCAL_USER_ID,
    )
    writeJson(KEYS.focusTopics, [...others, ...ensured])
  }
  return ensured
}

export function saveFocusTopics(items: FocusTopic[]): void {
  saveAll(KEYS.focusTopics, items)
}

export function listLifeCards(): LifeCard[] {
  ensureSeeded()
  ensureLifeCardDefaults()
  return listForUser<LifeCard>(KEYS.lifeCards).map((card) => ({
    ...card,
    tags: card.tags ?? [],
    content: card.content ?? '',
  }))
}

/** 写回时保留其他用户数据，确保 userId 隔离 */
export function saveLifeCards(items: LifeCard[]): void {
  const others = readJson<LifeCard[]>(KEYS.lifeCards, []).filter(
    (card) => card.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.lifeCards, [...others, ...items])
}

export function deleteLifeCard(id: string): void {
  saveLifeCards(listLifeCards().filter((card) => card.id !== id))
}

interface LegacyAnnualGoal {
  id: string
  year: number
  title: string
  tag?: string
  note?: string
  done?: boolean
  createdAt: string
  updatedAt: string
  userId: string
}

type StoredAnnualGoal = AnnualGoal | LegacyAnnualGoal

/** 旧版「一条目标一条记录」结构 → 勾选框行；同一年的多份内容合并成一份文档 */
function migrateAnnualGoal(item: StoredAnnualGoal): AnnualGoal {
  if ('blocks' in item && Array.isArray(item.blocks)) {
    return {
      ...item,
      blocks: item.blocks
        .filter((block): block is AnnualGoalBlock => Boolean(block && block.id))
        .map((block) => ({
          id: block.id,
          type: block.type === 'check' ? 'check' : 'text',
          text: block.text ?? '',
          checked: block.type === 'check' ? Boolean(block.checked) : undefined,
        })),
    }
  }
  const legacy = item as LegacyAnnualGoal
  return {
    id: legacy.id,
    year: legacy.year,
    blocks: [
      {
        id: legacy.id,
        type: 'check',
        text: legacy.title,
        checked: Boolean(legacy.done),
      },
    ],
    createdAt: legacy.createdAt,
    updatedAt: legacy.updatedAt,
    userId: legacy.userId,
  }
}

/** 年度清单不注入示例数据，初始为真正空态；读取口做旧数据迁移与字段兜底 */
export function listAnnualGoals(): AnnualGoal[] {
  const stored = listForUser<StoredAnnualGoal>(KEYS.annualGoals)
  const docs = stored.map(migrateAnnualGoal)
  const needsWrite = stored.some(
    (item, index) =>
      !('blocks' in item) ||
      !Array.isArray(item.blocks) ||
      JSON.stringify(item.blocks) !== JSON.stringify(docs[index].blocks),
  )

  // 同一年份只保留一份文档，其余合并进最早那份（避免旧数据产生多个同年文档）
  const byYear = new Map<number, AnnualGoal>()
  for (const doc of [...docs].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const current = byYear.get(doc.year)
    if (!current) {
      byYear.set(doc.year, doc)
      continue
    }
    const seen = new Set(current.blocks.map((block) => block.id))
    current.blocks.push(...doc.blocks.filter((block) => !seen.has(block.id)))
    current.updatedAt = doc.updatedAt > current.updatedAt ? doc.updatedAt : current.updatedAt
  }
  const result = [...byYear.values()]
  if (needsWrite || result.length !== stored.length) saveAnnualGoals(result)
  return result
}

export function saveAnnualGoals(items: AnnualGoal[]): void {
  const others = readJson<AnnualGoal[]>(KEYS.annualGoals, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.annualGoals, [...others, ...items])
}

export function deleteAnnualGoal(id: string): void {
  saveAnnualGoals(listAnnualGoals().filter((goal) => goal.id !== id))
}

export function listAnniversaries(): Anniversary[] {
  return listForUser<Anniversary>(KEYS.anniversaries).map((item) => ({
    ...item,
    repeatYearly: item.repeatYearly ?? false,
  }))
}

export function saveAnniversaries(items: Anniversary[]): void {
  const others = readJson<Anniversary[]>(KEYS.anniversaries, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.anniversaries, [...others, ...items])
}

export function deleteAnniversary(id: string): void {
  saveAnniversaries(listAnniversaries().filter((item) => item.id !== id))
}

export function listChatSessions(): ChatSession[] {
  return listForUser<ChatSession>(KEYS.chatSessions).sort((a, b) =>
    b.updatedAt.localeCompare(a.updatedAt),
  )
}

export function saveChatSessions(items: ChatSession[]): void {
  const others = readJson<ChatSession[]>(KEYS.chatSessions, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.chatSessions, [...others, ...items])
}

export function listChatMessages(sessionId?: string): ChatMessage[] {
  const items = listForUser<ChatMessage>(KEYS.chatMessages).sort((a, b) =>
    a.createdAt.localeCompare(b.createdAt),
  )
  return sessionId ? items.filter((item) => item.sessionId === sessionId) : items
}

export function saveChatMessages(items: ChatMessage[]): void {
  const others = readJson<ChatMessage[]>(KEYS.chatMessages, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.chatMessages, [...others, ...items])
}

export function listPendingActions(): PendingAction[] {
  return listForUser<PendingAction>(KEYS.pendingActions).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )
}

export function savePendingActions(items: PendingAction[]): void {
  const others = readJson<PendingAction[]>(KEYS.pendingActions, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.pendingActions, [...others, ...items])
}

export function listAutomationTasks(): AutomationTask[] {
  return listForUser<AutomationTask>(KEYS.automationTasks).sort((a, b) =>
    b.createdAt.localeCompare(a.createdAt),
  )
}

export function saveAutomationTasks(items: AutomationTask[]): void {
  const others = readJson<AutomationTask[]>(KEYS.automationTasks, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.automationTasks, [...others, ...items])
}

export function listAutomationRuns(): AutomationRun[] {
  return listForUser<AutomationRun>(KEYS.automationRuns).sort((a, b) =>
    b.startedAt.localeCompare(a.startedAt),
  )
}

export function saveAutomationRuns(items: AutomationRun[]): void {
  const others = readJson<AutomationRun[]>(KEYS.automationRuns, []).filter(
    (item) => item.userId !== LOCAL_USER_ID,
  )
  writeJson(KEYS.automationRuns, [...others, ...items])
}
