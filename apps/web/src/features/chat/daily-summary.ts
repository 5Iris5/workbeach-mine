import type { DailySummary } from '@workbeach/shared'
import {
  listAnniversaries,
  listFocusSessions,
  listHabitCheckIns,
  listHealthGoals,
  listMoodEntries,
  listNotes,
  listSchedules,
  listTasks,
} from '../../mocks/db'
import { formatDate, shiftDate } from '../../lib/date'
import { listHolidayPeriods } from '../../lib/holidays'
import {
  anniversariesOnDate,
  holidayOnDate,
  summarizeSleep,
} from '../calendar/logic'
import { evaluateTodayCards, formatSleepHours } from '../health/logic'

export function sleepSummaryText(sleep: ReturnType<typeof summarizeSleep>): string {
  if (sleep.mode === 'none') return '未记录'
  if (sleep.mode === 'partial') {
    return sleep.parts.map((part) => `${part.label} ${part.time ?? '未记录'}`).join(' · ')
  }
  return formatSleepHours(sleep.hours ?? 0)
}

/** 与日历页「当日回顾」同源的只读聚合，供 /api/review/daily 与聊天日报卡使用 */
export function summarizeDay(date: string): DailySummary {
  const dayTasks = listTasks().filter(
    (task) =>
      task.focusDate === date &&
      task.cycle === 'day' &&
      (task.category === 'study' || task.category === 'work'),
  )
  const schedules = listSchedules().filter((item) => item.date === date)
  const moodEntry = listMoodEntries().find((item) => item.date === date) ?? null
  // 早睡打卡常在前一晚、早起在当天早上，跨日凑出一对
  const checkIns = listHabitCheckIns().filter(
    (item) => item.date >= shiftDate(date, -1) && item.date <= date,
  )
  const sleep = summarizeSleep(checkIns, date)
  const healthGoal = listHealthGoals()[0]
  const healthDone = healthGoal
    ? evaluateTodayCards(checkIns.filter((item) => item.date === date), date, healthGoal).filter(
        (card) => card.done,
      ).length
    : 0
  const focusMinutes = listFocusSessions()
    .filter((item) => item.date === date && item.status === 'completed')
    .reduce((sum, item) => sum + item.minutes, 0)
  const noteCount = listNotes().filter(
    (note) => formatDate(new Date(note.createdAt)) === date,
  ).length
  const holidayName = holidayOnDate(listHolidayPeriods(Number(date.slice(0, 4))), date)?.name
  const anniversaryTitles = anniversariesOnDate(listAnniversaries(), date).map(
    (item) => item.title,
  )

  return {
    date,
    mood: moodEntry?.mood ?? null,
    sleep: {
      mode: sleep.mode,
      hours: sleep.hours,
      text: sleepSummaryText(sleep),
    },
    tasksDone: dayTasks.filter((task) => task.status === 'done').length,
    tasksTotal: dayTasks.length,
    scheduleCount: schedules.length,
    healthDone,
    healthTotal: 8,
    focusMinutes,
    noteCount,
    holidayName,
    anniversaryTitles,
  }
}
