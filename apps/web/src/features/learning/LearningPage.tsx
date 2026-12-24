import { useEffect, useMemo } from 'react'
import { useSearchParams } from 'react-router-dom'
import { formatDate } from '../../lib/date'
import { useFocusSummary } from '../focus/hooks/useFocusSessions'
import { DateBar } from './components/DateBar'
import { FocusTimerCard } from './components/FocusTimerCard'
import { CheckInCard } from './components/CheckInCard'
import { CycleTaskCard } from './components/CycleTaskCard'
import { DailyFocusCard } from './components/DailyFocusCard'
import { TopicManagerCard } from './components/TopicManagerCard'
import './learning.css'

export function LearningPage() {
  const today = formatDate(new Date())
  const [searchParams, setSearchParams] = useSearchParams()
  const rawDate = searchParams.get('date')
  // 顶部日期筛选禁止选未来：URL 手写成未来日期时一并回落到今天
  const selectedDate = useMemo(
    () =>
      rawDate && /^\d{4}-\d{2}-\d{2}$/.test(rawDate) && rawDate <= today
        ? rawDate
        : today,
    [rawDate, today],
  )
  const readOnly = selectedDate !== today

  useEffect(() => {
    if (rawDate !== selectedDate) {
      setSearchParams({ date: selectedDate }, { replace: true })
    }
  }, [rawDate, selectedDate, setSearchParams])

  const summaryQuery = useFocusSummary(selectedDate)
  const summary = summaryQuery.data

  function selectDate(date: string) {
    setSearchParams({ date })
  }

  return (
    <div className="learning-page">
      <header className="learning-header">
        <p className="learning-eyebrow">02 / CALENDAR · 专注</p>
        <h1 className="learning-title">专注</h1>
        <p className="learning-subtitle">专注计时与记录 · 日/周/月周期任务 · 三段式打卡与标签管理</p>
      </header>

      <DateBar date={selectedDate} today={today} onSelect={selectDate} readOnly={readOnly} />

      <div className="learning-top">
        <div className="learning-left">
          <FocusTimerCard date={selectedDate} readOnly={readOnly} />
          <DailyFocusCard date={selectedDate} />
        </div>
        <div className="learning-side">
          <div className="learning-side-main">
            <TopicManagerCard readOnly={readOnly} />
            <CheckInCard summary={summary} />
          </div>
          <CycleTaskCard date={selectedDate} readOnly={readOnly} />
        </div>
      </div>
    </div>
  )
}
