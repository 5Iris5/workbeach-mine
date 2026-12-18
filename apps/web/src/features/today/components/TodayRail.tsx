import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Check, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import { isWorkday } from '../../../lib/holidays'
import { useHabitCheckIns, useHabits, useToggleHabitCheckIn } from '../../habits/hooks/useHabits'
import { useCreateNote } from '../../notes/hooks/useNotes'
import { useSettings, useUpdateOffWorkTime } from '../../settings/hooks/useSettings'

interface TodayRailProps {
  today: string
  onOpenFloatingNote: () => void
}

function Countdown({ offWorkTime }: { offWorkTime: string }) {
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const remaining = useMemo(() => {
    const [hours, minutes] = offWorkTime.split(':').map(Number)
    const target = new Date(now)
    target.setHours(hours, minutes, 0, 0)
    const diff = target.getTime() - now.getTime()
    if (diff <= 0) return null
    const totalMinutes = Math.floor(diff / 60000)
    const h = Math.floor(totalMinutes / 60)
    const m = totalMinutes % 60
    return `${h}小时${m}分`
  }, [now, offWorkTime])

  return (
    <div className="countdown-body">
      <div className="countdown-label">下班倒计时</div>
      <div className="countdown-value">{remaining ?? '今天可以下班啦'}</div>
      <div className="countdown-target">目标时间 {offWorkTime}</div>
    </div>
  )
}

export function TodayRail({ today, onOpenFloatingNote }: TodayRailProps) {
  const settingsQuery = useSettings()
  const updateOffWorkTime = useUpdateOffWorkTime()
  const habitsQuery = useHabits()
  const checkInsQuery = useHabitCheckIns(today)
  const toggleCheckIn = useToggleHabitCheckIn()
  const createNote = useCreateNote()
  const [noteDraft, setNoteDraft] = useState('')
  const [showHabitList, setShowHabitList] = useState(false)

  const settings = settingsQuery.data
  const habits = habitsQuery.data ?? []
  const checkIns = checkInsQuery.data ?? []
  const checkedCount = checkIns.filter((item) => item.done).length
  const isWork = isWorkday(new Date())

  async function handleSaveNote() {
    const content = noteDraft.trim()
    if (!content) return
    await createNote.mutateAsync(content)
    setNoteDraft('')
  }

  return (
    <aside className="today-rail">
      <section className="panel rail-date">
        <div className="rail-eyebrow">TODAY</div>
        <div className="rail-date-value">
          <strong>{new Date().getDate()}</strong>
          <span>{new Date().getMonth() + 1}月</span>
        </div>
      </section>

      {isWork && settings && (
        <section className="panel rail-countdown">
          <Countdown offWorkTime={settings.offWorkTime} />
          <label className="countdown-setting">
            下班时间
            <input
              type="time"
              value={settings.offWorkTime}
              onChange={(event) =>
                updateOffWorkTime.mutate(event.target.value)
              }
            />
          </label>
        </section>
      )}

      <section className="panel rail-habits">
        <header className="panel-head">
          <h2 className="panel-title">每日习惯</h2>
          <button
            type="button"
            className="icon-btn"
            aria-label="展开习惯列表"
            onClick={() => setShowHabitList((value) => !value)}
          >
            <ArrowUpRight size={14} />
          </button>
        </header>
        <div className="habit-summary">
          <span>已打卡</span>
          <strong>
            {checkedCount} / {habits.length}
          </strong>
        </div>
        {showHabitList && (
          <ul className="habit-list">
            {habits.map((habit) => {
              const checked = checkIns.some(
                (item) => item.habitId === habit.id && item.done,
              )
              return (
                <li key={habit.id}>
                  <button
                    type="button"
                    className={`habit-check${checked ? ' checked' : ''}`}
                    onClick={() =>
                      toggleCheckIn.mutate({
                        habitId: habit.id,
                        date: today,
                        done: !checked,
                      })
                    }
                  >
                    {checked && <Check size={12} strokeWidth={2.5} />}
                  </button>
                  <span>{habit.name}</span>
                </li>
              )
            })}
          </ul>
        )}
      </section>

      <section className="panel rail-note">
        <header className="panel-head">
          <div className="rail-eyebrow">QUICK NOTE</div>
          <Link
            className="icon-btn"
            to="/inspiration"
            aria-label="打开灵感"
            title="打开灵感"
          >
            <ArrowUpRight size={14} />
          </Link>
        </header>
        <p className="note-hint">随手记下一点想法</p>
        <textarea
          className="note-textarea"
          value={noteDraft}
          onChange={(event) => setNoteDraft(event.target.value)}
          placeholder="把此刻的想法写在这里…"
          rows={4}
        />
        <div className="note-foot">
          <button
            type="button"
            className="text-action"
            onClick={() => void handleSaveNote()}
          >
            保存为一条记录
          </button>
          <button
            type="button"
            className="text-action"
            onClick={onOpenFloatingNote}
          >
            浮动便签 <ArrowUpRight size={12} />
          </button>
        </div>
        <div className="note-autosave">自动保存到本地</div>
      </section>

      <div className="rail-encourage">
        <span className="rail-encourage-icon" aria-hidden="true">
          <Sparkles size={15} />
        </span>
        <span>A LITTLE SPACE FOR YOU</span>
      </div>
    </aside>
  )
}
