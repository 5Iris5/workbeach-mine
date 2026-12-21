import { describe, expect, it } from 'vitest'
import {
  detectMood,
  extractMentionedSchedule,
  extractMentionedTask,
  extractScheduleTitle,
  extractTaskKeyword,
  extractTitle,
  formatDailySummaryText,
  matchMentionedTasks,
  inferTaskCategory,
  isExplicitCancel,
  isExplicitConfirmation,
  parseClockTime,
  parseHabitCommand,
  parseOrdinal,
  parseTargetDate,
  parseTaskCycle,
  splitClauses,
} from './logic'

describe('chat parsing logic', () => {
  it('normalizes relative and explicit dates', () => {
    expect(parseTargetDate('明天交周报', '2026-12-21')?.date).toBe('2026-12-22')
    expect(parseTargetDate('后天开会', '2026-12-21')?.date).toBe('2026-12-23')
    expect(parseTargetDate('下周三交稿', '2026-12-21')?.date).toBe('2026-12-30')
    expect(parseTargetDate('2026-12-25 任务', '2026-12-21')?.date).toBe('2026-12-25')
    expect(parseTargetDate('下周交稿', '2026-12-21')?.ambiguous).toBeTruthy()
  })

  it('parses Chinese and numeric clock times', () => {
    expect(parseClockTime('下午三点约了牙医')).toBe('15:00')
    expect(parseClockTime('明天上午10点半开会')).toBe('10:30')
    expect(parseClockTime('晚上8点散步')).toBe('20:00')
    expect(parseClockTime('15:45 复盘')).toBe('15:45')
  })

  it('maps 科研/项目 to work and leaves unknown category null', () => {
    expect(inferTaskCategory('加个科研项目任务')).toBe('work')
    expect(inferTaskCategory('明天交周报')).toBe('work')
    expect(inferTaskCategory('阅读 20 页')).toBe('study')
    expect(inferTaskCategory('加一件事')).toBeNull()
    expect(parseTaskCycle('每周一建任务')).toBe('week')
    expect(parseTaskCycle('月任务复盘')).toBe('month')
  })

  it('detects mood and habit commands', () => {
    expect(detectMood('今天有点累')).toBe('frown')
    expect(detectMood('今天很开心')).toBe('laugh')
    expect(parseHabitCommand('喝水 800 毫升')).toMatchObject({ waterMl: 800, habitId: 'health-water' })
    expect(parseHabitCommand('早睡 23:20')).toMatchObject({ checkedInAt: '23:20', habitId: 'health-sleep' })
    expect(parseHabitCommand('称重 62.5kg')).toMatchObject({ weightKg: 62.5, habitId: 'health-weigh' })
  })

  it('extracts titles and splits clauses only on explicit separators', () => {
    expect(extractTitle('加个工作任务：明天交周报', /加个|任务/)).toBe('明天交周报')
    expect(extractScheduleTitle('下午三点约了牙医')).toBe('牙医')
    expect(extractScheduleTitle('明天上午10点半开会')).toBe('开会')
    expect(extractScheduleTitle('加个日程：跑步')).toBe('跑步')
    expect(parseOrdinal('今日安排第一项：跑步')).toBe(1)
    expect(extractMentionedSchedule('今日安排：跑步')).toBe('跑步')
    expect(extractMentionedSchedule('今日安排第一项：跑步')).toBeNull()
    expect(splitClauses('加个任务：买菜；记个灵感：厨房收纳')).toEqual([
      '加个任务：买菜',
      '记个灵感：厨房收纳',
    ])
    expect(splitClauses('今日任务：研究ai机器人与mcp。已完成。另外加个工作任务：补齐前端')).toEqual([
      '今日任务：研究ai机器人与mcp',
      '已完成',
      '加个工作任务：补齐前端',
    ])
    expect(extractMentionedTask('今日任务：研究ai机器人与mcp')).toBe('研究ai机器人与mcp')
    expect(extractMentionedTask('今日任务中的 研究ai机器人与mcp 这项 帮我勾选上')).toBeNull()
    expect(extractTaskKeyword('今日任务中的 研究ai机器人与mcp 这项 帮我勾选上')).toBe('研究ai机器人与mcp')
    const tasks = [
      { id: '1', title: '研究ai机器人与mcp' },
      { id: '2', title: '聊天页功能初步完成前端部分' },
      { id: '3', title: '研究ai机器人' },
    ]
    expect(matchMentionedTasks('完成了 研究ai机器人与mcp与聊天页功能初步完成前端部分', tasks).map((t) => t.id)).toEqual(['1', '2'])
    expect(matchMentionedTasks('完成了 研究ai机器人与mcp、聊天页功能初步完成前端部分', tasks).map((t) => t.id)).toEqual(['1', '2'])
    expect(isExplicitConfirmation('确认执行')).toBe(true)
    expect(isExplicitCancel('取消')).toBe(true)
  })

  it('formats daily summary text', () => {
    const text = formatDailySummaryText({
      date: '2026-12-21',
      mood: 'meh',
      sleep: { mode: 'none', text: '未记录' },
      tasksDone: 1,
      tasksTotal: 3,
      scheduleCount: 2,
      healthDone: 0,
      healthTotal: 8,
      focusMinutes: 75,
      noteCount: 4,
      anniversaryTitles: [],
    })
    expect(text).toContain('心情：平静')
    expect(text).toContain('1 / 3 完成')
    expect(text).toContain('1h 15m')
    expect(text).toContain('新增灵感：4 条')
  })
})
