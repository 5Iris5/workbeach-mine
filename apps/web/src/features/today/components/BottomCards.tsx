import { Link } from 'react-router-dom'
import { useFocusSummary } from '../../focus/hooks/useFocusSessions'
import { useSchedules } from '../../schedules/hooks/useSchedules'
import { useTodayHealthProgress } from '../../health/hooks'

interface BottomCardsProps {
  today: string
}

export function BottomCards({ today }: BottomCardsProps) {
  const focusQuery = useFocusSummary(today)
  const schedulesQuery = useSchedules({ date: today })
  const healthProgress = useTodayHealthProgress(today)

  const focusMinutes = focusQuery.data?.totalMinutes ?? 0
  const workSchedules = (schedulesQuery.data ?? []).filter(
    (item) => item.category === 'work',
  )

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
            : '去学习页开始专注'}
        </p>
      </Link>

      <section className="panel bottom-card work-card">
        <header className="panel-head">
          <h2 className="panel-title">工作进度</h2>
          <span className="panel-placeholder-tag">占位</span>
        </header>
        <div className="work-icon">▣</div>
        <p className="bottom-caption">一个灵感，也可以是个起点。</p>
        <p className="bottom-subcaption">今日工作事项 {workSchedules.length} 项</p>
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
