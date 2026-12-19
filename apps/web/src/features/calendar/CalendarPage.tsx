import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { ArrowUpRight, CalendarDays } from 'lucide-react'
import { formatDate, shiftDate } from '../../lib/date'
import { holidayDatesOfYear, listHolidayPeriods } from '../../lib/holidays'
import { useFocusSummary } from '../focus/hooks/useFocusSessions'
import { useHealthCheckIns, useHealthGoal } from '../health/hooks'
import { evaluateTodayCards } from '../health/logic'
import { useMood } from '../moods/hooks/useMoods'
import { useSchedules } from '../schedules/hooks/useSchedules'
import { useTasks } from '../tasks/hooks/useTasks'
import { useAnniversaries, useAnnualGoals } from './hooks'
import {
  anniversaryDatesInYear,
  anniversariesOnDate,
  holidayOnDate,
  parseDayKey,
  summarizeSleep,
  toDayKey,
} from './logic'
import { YearProgressCard } from './components/YearProgressCard'
import { MonthCalendarCard } from './components/MonthCalendarCard'
import { DayReviewCard } from './components/DayReviewCard'
import { HolidayCard } from './components/HolidayCard'
import { AnniversaryCard } from './components/AnniversaryCard'
import { AnnualGoalsCard } from './components/AnnualGoalsCard'
import './calendar.css'

export function CalendarPage() {
  const today = formatDate(new Date())
  const { year: todayYear, month: todayMonth } = parseDayKey(today)
  const [viewYear, setViewYear] = useState(todayYear)
  const [viewMonth, setViewMonth] = useState(todayMonth)
  const [selectedDate, setSelectedDate] = useState(today)

  const monthFrom = toDayKey(viewYear, viewMonth, 1)
  const monthTo = toDayKey(viewYear, viewMonth + 1, 0)
  const selectedYear = parseDayKey(selectedDate).year

  const anniversariesQuery = useAnniversaries()
  const anniversaries = useMemo(
    () => anniversariesQuery.data ?? [],
    [anniversariesQuery.data],
  )
  const goalsQuery = useAnnualGoals(todayYear)
  const monthTasksQuery = useTasks({
    from: monthFrom,
    to: monthTo,
    categories: ['study', 'work'],
  })
  const monthSchedulesQuery = useSchedules({ from: monthFrom, to: monthTo })

  const dayTasksQuery = useTasks({
    focusDate: selectedDate,
    cycle: 'day',
    categories: ['study', 'work'],
  })
  const daySchedulesQuery = useSchedules({ date: selectedDate })
  const moodQuery = useMood(selectedDate)
  // 早睡打卡常在前一晚、早起在当天早上，取跨日范围才能凑出一对
  const dayCheckInsQuery = useHealthCheckIns(shiftDate(selectedDate, -1), selectedDate)
  const healthGoalQuery = useHealthGoal()
  const focusQuery = useFocusSummary(selectedDate)

  const activityDates = useMemo(() => {
    const dates = new Set<string>()
    for (const task of monthTasksQuery.data ?? []) {
      if (task.focusDate) dates.add(task.focusDate)
    }
    for (const schedule of monthSchedulesQuery.data ?? []) {
      dates.add(schedule.date)
    }
    return dates
  }, [monthTasksQuery.data, monthSchedulesQuery.data])

  const holidayDates = useMemo(
    () => new Set(holidayDatesOfYear(viewYear)),
    [viewYear],
  )
  const anniversaryDates = useMemo(
    () => new Set(anniversaryDatesInYear(anniversaries, viewYear)),
    [anniversaries, viewYear],
  )
  const specialDates = useMemo(() => {
    const merged = new Set(holidayDates)
    for (const date of anniversaryDates) merged.add(date)
    return merged
  }, [holidayDates, anniversaryDates])

  const dayCheckIns = dayCheckInsQuery.data ?? []
  const healthGoal = healthGoalQuery.data
  const healthDone = healthGoal
    ? evaluateTodayCards(dayCheckIns, selectedDate, healthGoal).filter(
        (card) => card.done,
      ).length
    : 0
  const dayTasks = dayTasksQuery.data ?? []
  const holidayName = holidayOnDate(
    listHolidayPeriods(selectedYear),
    selectedDate,
  )?.name

  function shiftMonth(delta: number) {
    const next = new Date(Date.UTC(viewYear, viewMonth - 1 + delta, 1))
    setViewYear(next.getUTCFullYear())
    setViewMonth(next.getUTCMonth() + 1)
  }

  function backToToday() {
    setViewYear(todayYear)
    setViewMonth(todayMonth)
    setSelectedDate(today)
  }

  return (
    <div className="cal-page">
      <header className="cal-header">
        <div>
          <p className="cal-eyebrow">
            <CalendarDays size={13} strokeWidth={1.9} /> CALENDAR
          </p>
          <h1 className="cal-title">日历</h1>
          <p className="cal-subtitle">把时间、纪念日与一年的目标放在同一张视野里</p>
        </div>
        <button type="button" className="cal-today-btn" onClick={backToToday}>
          回到今天
        </button>
      </header>

      <div className="cal-layout">
        <div className="cal-main">
          <MonthCalendarCard
            year={viewYear}
            month={viewMonth}
            today={today}
            selectedDate={selectedDate}
            activityDates={activityDates}
            holidayDates={specialDates}
            onSelectDate={setSelectedDate}
            onPrevMonth={() => shiftMonth(-1)}
            onNextMonth={() => shiftMonth(1)}
          />
          <DayReviewCard
            data={{
              date: selectedDate,
              mood: moodQuery.data ?? null,
              sleep: summarizeSleep(dayCheckIns, selectedDate),
              tasksDone: dayTasks.filter((task) => task.status === 'done').length,
              tasksTotal: dayTasks.length,
              scheduleCount: (daySchedulesQuery.data ?? []).length,
              healthDone,
              healthTotal: 8,
              focusMinutes: focusQuery.data?.totalMinutes ?? 0,
              holidayName,
              anniversaryTitles: anniversariesOnDate(anniversaries, selectedDate).map(
                (item) => item.title,
              ),
            }}
          />
        </div>

        <aside className="cal-rail">
          <YearProgressCard today={today} />
          <HolidayCard
            year={todayYear}
            today={today}
            periods={listHolidayPeriods(todayYear)}
          />
          <AnniversaryCard today={today} anniversaries={anniversaries} />
          <AnnualGoalsCard
            year={todayYear}
            doc={goalsQuery.data?.[0] ?? null}
          />
          <Link className="cal-archive-row" to="/calendar/goals">
            <span>{todayYear - 1} 目标清单</span>
            <span className="cal-archive-link">
              查看全部 <ArrowUpRight size={13} strokeWidth={1.9} />
            </span>
          </Link>
        </aside>
      </div>
    </div>
  )
}
