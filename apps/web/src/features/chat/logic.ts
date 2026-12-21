import {
  HEALTH_HABIT_ID,
  type DailySummary,
  type MoodValue,
  type TaskCategory,
  type TaskCycle,
} from '@workbeach/shared'
import { shiftDate } from '../../lib/date'

export const MOOD_LABELS: Record<MoodValue, string> = {
  laugh: '开心',
  meh: '平静',
  frown: '难过',
  worried: '焦虑',
}

export interface ParsedDate {
  date: string
  /** 语义不确定，需要先反问 */
  ambiguous?: string
}

const WEEKDAY_MAP: Record<string, number> = {
  一: 1, 二: 2, 三: 3, 四: 4, 五: 5, 六: 6, 日: 0, 天: 0,
}

/** 把「今天 / 明天 / 下周三 / 3月5日 / 2026-12-25」等归一化到 YYYY-MM-DD */
export function parseTargetDate(text: string, today: string): ParsedDate | null {
  const iso = text.match(/\b(\d{4})-(\d{2})-(\d{2})\b/)
  if (iso) return { date: iso[0] }

  const monthDay = text.match(/(\d{1,2})月(\d{1,2})[日号]?/)
  if (monthDay) {
    const year = Number(today.slice(0, 4))
    const month = Number(monthDay[1])
    const day = Number(monthDay[2])
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const candidate = `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`
      return { date: candidate < today ? `${year + 1}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}` : candidate }
    }
  }

  if (/大后天/.test(text)) return { date: shiftDate(today, 3) }
  if (/后天/.test(text)) return { date: shiftDate(today, 2) }
  if (/明[天日]/.test(text)) return { date: shiftDate(today, 1) }
  if (/今[天日]|当日/.test(text)) return { date: today }
  if (/昨[天日]/.test(text)) return { date: shiftDate(today, -1) }

  const nextWeek = text.match(/下(?:周|星期)([一二三四五六日天])/)
  if (nextWeek) {
    const target = WEEKDAY_MAP[nextWeek[1]]
    const current = new Date(`${today}T00:00:00`).getDay()
    const daysToNextMonday = 7 - ((current + 6) % 7)
    return { date: shiftDate(today, daysToNextMonday + ((target + 6) % 7)) }
  }

  if (/下周|下星期/.test(text)) {
    return {
      date: shiftDate(today, 7),
      ambiguous: '「下周」具体指哪一天？请说清星期几或具体日期。',
    }
  }

  const week = text.match(/(?:这周|本周|周|星期)([一二三四五六日天])/)
  if (week) {
    const target = WEEKDAY_MAP[week[1]]
    const current = new Date(`${today}T00:00:00`).getDay()
    const delta = (target - current + 7) % 7
    return { date: shiftDate(today, delta === 0 ? 7 : delta) }
  }

  return null
}

const CN_DIGITS: Record<string, number> = {
  零: 0, 一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
  十一: 11, 十二: 12,
}

/** 提取「下午三点」「15:00」「上午10点半」等时刻，统一 HH:mm */
export function parseClockTime(text: string): string | undefined {
  const colon = text.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2}):(\d{2})/)
  if (colon) return normalizeHour(colon[1], Number(colon[2]), Number(colon[3]))
  const numeric = text.match(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2})点(半|\d{1,2}分?)?/)
  if (numeric) {
    const minute = numeric[3] === '半' ? 30 : numeric[3] ? Number(numeric[3].replace('分', '')) : 0
    return normalizeHour(numeric[1], Number(numeric[2]), minute)
  }
  const chinese = text.match(/(上午|早上|中午|下午|晚上)?\s*([一二两三四五六七八九十]+)点(半)?/)
  if (chinese) {
    const hour = CN_DIGITS[chinese[2]]
    if (hour !== undefined) return normalizeHour(chinese[1], hour, chinese[3] ? 30 : 0)
  }
  return undefined
}

function normalizeHour(period: string | undefined, hour: number, minute: number): string | undefined {
  let fixed = hour
  if (period === '下午' || period === '晚上') {
    if (fixed < 12) fixed += 12
  } else if ((period === '上午' || period === '早上') && fixed === 12) {
    fixed = 0
  }
  if (fixed < 0 || fixed > 23 || minute < 0 || minute > 59) return undefined
  return `${String(fixed).padStart(2, '0')}:${String(minute).padStart(2, '0')}`
}

/** 「科研 / 项目」按既定口径映射为 work；完全没有线索时返回 null，要求反问 */
export function inferTaskCategory(text: string): TaskCategory | null {
  if (/工作|科研|项目|周报|汇报|方案|会议|上线|需求|代码|bug|OKR/i.test(text)) return 'work'
  if (/学习|阅读|读书|论文|课程|复习|练习|专注|看书|刷题|英语/.test(text)) return 'study'
  return null
}

export function parseTaskCycle(text: string): TaskCycle {
  if (/月任务|每月/.test(text)) return 'month'
  if (/周任务|每周/.test(text)) return 'week'
  return 'day'
}

export function detectMood(text: string): MoodValue | null {
  if (/开心|高兴|愉快|棒|顺畅|惊喜/.test(text)) return 'laugh'
  if (/焦虑|担心|烦躁|紧张|不安|压力/.test(text)) return 'worried'
  if (/累|难过|低落|沮丧|疲惫|困|不开心|崩溃|烦/.test(text)) return 'frown'
  if (/平静|还行|一般|平淡|安稳|不错/.test(text)) return 'meh'
  return null
}

export interface ParsedHabit {
  habitId: string
  label: string
  done: boolean
  waterMl?: number
  checkedInAt?: string
  weightKg?: number
  selectedItems?: string[]
}

/** 识别「喝水 800 毫升」「早睡 23:20」「称重 62.5kg」等健康打卡 */
export function parseHabitCommand(text: string): ParsedHabit | null {
  const water = text.match(/喝水\s*(\d{2,5})\s*(?:毫升|ml)?/i)
  if (water) {
    return {
      habitId: HEALTH_HABIT_ID.water,
      label: `喝水 ${water[1]} 毫升`,
      done: true,
      waterMl: Number(water[1]),
    }
  }
  const sleepTime = parseClockTime(text)
  if (/早睡/.test(text)) {
    return {
      habitId: HEALTH_HABIT_ID.sleep,
      label: sleepTime ? `早睡 ${sleepTime}` : '早睡',
      done: Boolean(sleepTime),
      checkedInAt: sleepTime,
    }
  }
  if (/早起/.test(text)) {
    return {
      habitId: HEALTH_HABIT_ID.wake,
      label: sleepTime ? `早起 ${sleepTime}` : '早起',
      done: Boolean(sleepTime),
      checkedInAt: sleepTime,
    }
  }
  const weight = text.match(/称重\s*(\d{2,3}(?:\.\d)?)\s*(?:kg|公斤|千克)?/i)
  if (weight) {
    return {
      habitId: HEALTH_HABIT_ID.weigh,
      label: `称重 ${weight[1]} kg`,
      done: true,
      weightKg: Number(weight[1]),
    }
  }
  if (/泡脚/.test(text)) {
    return { habitId: HEALTH_HABIT_ID.footbath, label: '泡脚', done: true }
  }
  return null
}

/** 提取「加个任务：交周报」或「加个任务「交周报」」中的标题 */
export function extractTitle(text: string, keywords: RegExp): string {
  const quoted = text.match(/[：:「」《》"']\s*([^：:「」《》"']+)/)
  if (quoted) return quoted[1].trim().replace(/[。！!]+$/, '')
  return text
    .replace(keywords, '')
    .replace(/^(加个|新增|新建|帮我|请|一条|一个|把|给|明天|后天|今天|下周[一二三四五六日天]?|本周|这周|上午|下午|晚上|早上|周[一二三四五六日天])+/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[。！!]+$/, '')
}

/** 从「下午三点约了牙医」「明天上午 10 点开会」中抽出干净的日程标题 */
export function extractScheduleTitle(text: string): string {
  const quoted = text.match(/[：:「」《》"']\s*([^：:「」《》"']+)/)
  return (quoted ? quoted[1] : text)
    .replace(/(加个|新增|新建|加一条|安排)?日程[：:]?/g, '')
    .replace(/\b\d{4}-\d{2}-\d{2}\b|\d{1,2}月\d{1,2}[日号]?/g, '')
    .replace(/(上午|早上|中午|下午|晚上)?\s*(\d{1,2}[:：]\d{2}|[一二两三四五六七八九十\d]{1,2}点(半|\d{1,2}分?)?)/g, '')
    .replace(/大后天|后天|明[天日]|今[天日]|昨[天日]|下(?:周|星期)[一二三四五六日天]|下周|本周|这周|(?:周|星期)[一二三四五六日天]/g, '')
    .replace(/约了|预约|帮我|请|要|有|个|一条|的/g, '')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/[。！!，,]+$/, '')
}

/** 识别「勾选上 XX」「把 XX 勾了」「XX 标记完成」等勾选/完成指令，排除「完成了什么」这类问句 */
export function matchCompleteTask(text: string): boolean {
  if (/[?？]|什么|多少|几件|哪些|有没有|吗/.test(text)) return false
  return /(勾选上|勾选掉|勾选了|勾选完成|勾选\s+\S|勾上|勾掉|勾了|打勾|标记完成|标为完成|已完成|完成了|做完|完成掉)/.test(text)
}

/** 从勾选/完成指令中剥离范围词、标点与指令词，留下任务名关键词 */
export function extractTaskKeyword(text: string): string {
  return text
    .replace(/(?:今天|今日|明天|当日|本周|这周|下周[一二三四五六日天]?|周[一二三四五六日天]?)?(?:任务|待办)(?:中|里)?的?/g, ' ')
    .replace(/(?:帮我|请|给我|把|将|勾选上|勾选|勾上|勾掉|勾了|打勾|标记完成|标为完成|已完成|完成了|做完|完成掉|完成|这[项个条]|那[项个条]|这个|那个)/g, ' ')
    .replace(/[：:「」《》"'，,。！!？?、]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 识别「今日任务：研究ai机器人与mcp」这类只提及任务、不含动作的分句，供后续「已完成」承接 */
export function extractMentionedTask(text: string): string | null {
  const match = text.match(
    /^(?:今天|今日|明天|当日|本周|这周|下周[一二三四五六日天]?|周[一二三四五六日天]?)?\s*(?:任务|待办)(?:中|里)?(?:[：:]|的)?\s*(.+)$/,
  )
  if (!match) return null
  if (matchCompleteTask(text) || /(加个|新增|新建|添加|约了|预约|开会|删除|删掉)/.test(text)) return null
  return extractTaskKeyword(match[1]) || null
}

export interface TaskTitleRef {
  id: string
  title: string
}

/**
 * 用已知任务标题反查输入文本：归一化大小写与空白，长标题优先，
 * 已覆盖字符区间内的短标题不再重复命中（避免「研究ai机器人」与「研究ai机器人与mcp」双计）。
 */
export function matchMentionedTasks<T extends TaskTitleRef>(text: string, tasks: T[]): T[] {
  const normalizedText = text.toLowerCase().replace(/\s+/g, '')
  const covered: Array<[number, number]> = []
  const matched: Array<{ task: T; start: number }> = []

  for (const task of [...tasks].sort((a, b) => b.title.length - a.title.length)) {
    const needle = task.title.toLowerCase().replace(/\s+/g, '')
    if (!needle) continue
    let from = 0
    while (from <= normalizedText.length - needle.length) {
      const start = normalizedText.indexOf(needle, from)
      if (start < 0) break
      const end = start + needle.length
      if (!covered.some(([s, e]) => start >= s && end <= e)) {
        covered.push([start, end])
        matched.push({ task, start })
        break
      }
      from = start + 1
    }
  }

  return matched.sort((a, b) => a.start - b.start).map((item) => item.task)
}

const CN_ORDINAL: Record<string, number> = {
  一: 1, 二: 2, 两: 2, 三: 3, 四: 4, 五: 5, 六: 6, 七: 7, 八: 8, 九: 9, 十: 10,
}

/** 解析「第一项 / 第 2 条」等序号，用于按位置定位今日安排 */
export function parseOrdinal(text: string): number | null {
  const match = text.match(/第\s*([一二两三四五六七八九十\d]{1,2})\s*[项条个]?/)
  if (!match) return null
  const raw = match[1]
  return /^\d+$/.test(raw) ? Number(raw) : CN_ORDINAL[raw] ?? null
}

/** 识别「今日安排第一项：跑步」「今日安排里的跑步」这类日程提及分句，供后续「已完成」承接 */
export function extractMentionedSchedule(text: string): string | null {
  if (!/(?:今日|今天|明天|当日)?(?:安排|日程)/.test(text)) return null
  if (matchCompleteTask(text) || /(加个|新增|新建|添加|约了|预约|开会|改到|挪到|删)/.test(text)) return null
  // 带「第 N 项」是定位/查询请求，要走只读清单，而不是静默承接
  if (/第[一二两三四五六七八九十\d]{1,2}[项条个]/.test(text)) return null
  const match = text.match(
    /(?:今日|今天|明天|当日)?(?:安排|日程)(?:中|里)?(?:[：:]|的)?\s*(.+)$/,
  )
  if (!match) return null
  return extractTaskKeyword(match[1]).replace(/^第[一二两三四五六七八九十\d]{1,2}[项条个]\s*/, '') || null
}

/** 拆一句多事（按分句符拆分，不拆标点逗号） */
export function splitClauses(text: string): string[] {
  return text
    .split(/[；;。！!]|，然后|然后|并且|另外/)
    .map((item) => item.trim().replace(/^(?:另外|然后|并且|同时)\s*/, '').replace(/^[，,、\s]+|[，,、\s]+$/g, ''))
    .filter(Boolean)
}

export function isExplicitConfirmation(text: string): boolean {
  return /^(确认|确定|是的|对|好|同意|确认执行|执行|就这样)[。！!～~\s]*$/.test(text.trim())
}

export function isExplicitCancel(text: string): boolean {
  return /^(取消|不用|不要|算了|不确认)[。！!～~\s]*$/.test(text.trim())
}

/** 稳定动作指纹（原型用 FNV-1a；阶段 2 由服务端 HMAC 替换） */
export function hashString(input: string): string {
  let hash = 0x811c9dc5
  for (let i = 0; i < input.length; i += 1) {
    hash ^= input.charCodeAt(i)
    hash = Math.imul(hash, 0x01000193)
  }
  return (hash >>> 0).toString(16).padStart(8, '0')
}

export function formatFocusMinutes(minutes: number): string {
  if (!minutes) return '0m'
  const hours = Math.floor(minutes / 60)
  const rest = minutes % 60
  return hours ? `${hours}h ${rest}m` : `${rest}m`
}

/** 日报文本（与日历页当日回顾同源口径） */
export function formatDailySummaryText(summary: DailySummary): string {
  const mood = summary.mood ? MOOD_LABELS[summary.mood] : '未记录'
  const lines = [
    `${summary.date} 当日小结`,
    `· 心情：${mood} · 睡眠：${summary.sleep.text}`,
    `· 学习 / 工作任务：${summary.tasksDone} / ${summary.tasksTotal} 完成`,
    `· 当日安排：${summary.scheduleCount} 条`,
    `· 健康打卡：${summary.healthDone} / ${summary.healthTotal}`,
    `· 专注时长：${formatFocusMinutes(summary.focusMinutes)}`,
    `· 新增灵感：${summary.noteCount} 条`,
  ]
  if (summary.holidayName || summary.anniversaryTitles.length > 0) {
    lines.push(`· 特殊日子：${[summary.holidayName, ...summary.anniversaryTitles].filter(Boolean).join(' · ')}`)
  }
  return lines.join('\n')
}
