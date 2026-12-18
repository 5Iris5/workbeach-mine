import { useState } from 'react'
import './today.css'
import { formatDate } from '../../lib/date'
import { useTasks } from '../tasks/hooks/useTasks'
import { useHabitCheckIns } from '../habits/hooks/useHabits'
import { useFocusSummary } from '../focus/hooks/useFocusSessions'
import { WelcomeCard } from './components/WelcomeCard'
import { FocusTasksCard } from './components/FocusTasksCard'
import { WeekCalendarCard } from './components/WeekCalendarCard'
import { DayScheduleCard } from './components/DayScheduleCard'
import { TodayRail } from './components/TodayRail'
import { BottomCards } from './components/BottomCards'
import { FloatingNote } from './components/FloatingNote'

export function TodayPage() {
  const today = formatDate(new Date())
  const [hidden, setHidden] = useState({ tasks: false, calendar: false })
  const [floatingOpen, setFloatingOpen] = useState(false)

  // 欢迎卡计数只统计日任务：周/月任务同样带 focusDate，不能混入「今日」口径
  const tasksQuery = useTasks({
    focusDate: today,
    cycle: 'day',
    categories: ['study', 'work'],
  })
  const focusQuery = useFocusSummary(today)
  const checkInsQuery = useHabitCheckIns(today)
  const tasks = tasksQuery.data ?? []
  const todoCount = tasks.filter((task) => task.status === 'todo').length
  const doneCount = tasks.filter((task) => task.status === 'done').length
  const arrangementCount = (checkInsQuery.data ?? []).filter(
    (item) => item.done,
  ).length

  return (
    <div className="today-page">
      <div className="today-layout">
        <div className="today-main">
          <WelcomeCard
            todoCount={todoCount}
            arrangementCount={arrangementCount}
            doneCount={doneCount}
            focusMinutes={focusQuery.data?.totalMinutes ?? 0}
          />

          <div className="today-card-row">
            <FocusTasksCard
              today={today}
              hidden={hidden.tasks}
              onToggleHidden={() =>
                setHidden((value) => ({ ...value, tasks: !value.tasks }))
              }
            />
            <WeekCalendarCard
              hidden={hidden.calendar}
              onToggleHidden={() =>
                setHidden((value) => ({ ...value, calendar: !value.calendar }))
              }
            />
          </div>

          <DayScheduleCard today={today} />
          <BottomCards today={today} />
        </div>

        <TodayRail
          today={today}
          onOpenFloatingNote={() => setFloatingOpen(true)}
        />
      </div>

      <FloatingNote
        open={floatingOpen}
        onClose={() => setFloatingOpen(false)}
      />
    </div>
  )
}
