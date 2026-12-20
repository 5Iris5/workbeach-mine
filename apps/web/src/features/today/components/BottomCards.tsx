import { Link } from 'react-router-dom'
import { useFocusSummary } from '../../focus/hooks/useFocusSessions'
import { useTodayHealthProgress } from '../../health/hooks'
import { useTasks } from '../../tasks/hooks/useTasks'

interface BottomCardsProps {
  today: string
}

export function BottomCards({ today }: BottomCardsProps) {
  const focusQuery = useFocusSummary(today)
  const healthProgress = useTodayHealthProgress(today)
  // 工作进度只统计当日「工作」分类的日任务，与今日重点任务的工作标签同源
  const workTasksQuery = useTasks({
    focusDate: today,
    cycle: 'day',
    categories: ['work'],
  })

  const focusMinutes = focusQuery.data?.totalMinutes ?? 0
  const workTasks = workTasksQuery.data ?? []
  const workDone = workTasks.filter((task) => task.status === 'done').length
  const workTotal = workTasks.length
  const workPercent = workTotal > 0 ? Math.round((workDone / workTotal) * 100) : 0

  return (
    <div className="bottom-cards">
      <Link to="/learning" className="panel bottom-card study-card">
        <header className="panel-head">
          <h2 className="panel-title">学习专注</h2>
        </header>
        <div className="bottom-value">
          {Math.floor(focusMinutes / 60)}h {focusMinutes % 60}m
        </div>
        <p className="bottom-caption">
          {focusQuery.data?.sessionCount
            ? `今日已完成 ${focusQuery.data.sessionCount} 个番茄`
            : '去专注页开始专注'}
        </p>
      </Link>

      <section className="panel bottom-card work-card">
        <header className="panel-head">
          <h2 className="panel-title">工作进度</h2>
        </header>
        <div className="bottom-value">
          {workDone}/{workTotal}
        </div>
        <p className="bottom-caption">
          {workTotal > 0
            ? `今日工作任务 · 完成率 ${workPercent}%`
            : '今天还没有工作任务'}
        </p>
      </section>

      <Link to="/health" className="panel bottom-card habit-card">
        <header className="panel-head">
          <h2 className="panel-title">健康习惯</h2>
        </header>
        <div className="bottom-value">
          {healthProgress.done}/{healthProgress.total}
        </div>
        <p className="bottom-caption">今日习惯打卡进度</p>
      </Link>
    </div>
  )
}
