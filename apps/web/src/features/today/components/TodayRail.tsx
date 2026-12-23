import { useEffect, useMemo, useState } from 'react'
import { ArrowUpRight, Sparkles } from 'lucide-react'
import { Link } from 'react-router-dom'
import type { MoodValue } from '@workbeach/shared'
import { isWorkday } from '../../../lib/holidays'
import { PastelIcon, type PastelIconName } from '../../../components/PastelIcon'
import { useSetMood, useMood } from '../../moods/hooks/useMoods'
import { useCreateNote } from '../../notes/hooks/useNotes'
import { useSettings, useUpdateOffWorkTime } from '../../settings/hooks/useSettings'

interface TodayRailProps {
  today: string
  onOpenFloatingNote: () => void
}

/** 仅草稿本地暂存，与 Note 记录（灵感页数据源）严格隔离 */
const NOTE_DRAFT_KEY = 'workbeach.note-draft'

const MOOD_OPTIONS: {
  value: MoodValue
  icon: PastelIconName
  label: string
}[] = [
  { value: 'laugh', icon: 'laugh', label: '开心' },
  { value: 'meh', icon: 'smile-plus', label: '平静' },
  { value: 'frown', icon: 'frown', label: '难过' },
  { value: 'worried', icon: 'worried', label: '焦虑' },
]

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
      <div className="countdown-label rail-icon-label">
        <PastelIcon name="hourglass" size={18} />
        下班倒计时
      </div>
      <div className="countdown-value">{remaining ?? '今天可以下班啦'}</div>
      <div className="countdown-target">目标时间 {offWorkTime}</div>
    </div>
  )
}

export function TodayRail({ today, onOpenFloatingNote }: TodayRailProps) {
  const settingsQuery = useSettings()
  const updateOffWorkTime = useUpdateOffWorkTime()
  const moodQuery = useMood(today)
  const setMood = useSetMood()
  const createNote = useCreateNote()
  const [noteDraft, setNoteDraft] = useState(
    () => window.localStorage.getItem(NOTE_DRAFT_KEY) ?? '',
  )
  const [now, setNow] = useState(new Date())

  useEffect(() => {
    if (noteDraft) window.localStorage.setItem(NOTE_DRAFT_KEY, noteDraft)
    else window.localStorage.removeItem(NOTE_DRAFT_KEY)
  }, [noteDraft])

  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 1000)
    return () => window.clearInterval(timer)
  }, [])

  const settings = settingsQuery.data
  const selectedMood = MOOD_OPTIONS.find(
    (option) => option.value === moodQuery.data?.mood,
  )
  const isWork = isWorkday(now)
  const weekday = ['星期日', '星期一', '星期二', '星期三', '星期四', '星期五', '星期六'][now.getDay()]
  const currentTime = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`

  async function handleSaveNote() {
    const content = noteDraft.trim()
    if (!content) return
    await createNote.mutateAsync({ content })
    window.localStorage.removeItem(NOTE_DRAFT_KEY)
    setNoteDraft('')
  }

  return (
    <aside className="today-rail">
      <section className="panel rail-date">
        <div className="rail-eyebrow">TODAY</div>
        <div className="rail-date-value">
          <strong>{now.getDate()}</strong>
          <span>{now.getMonth() + 1}月</span>
          <span className="rail-date-meta">
            {weekday} · {currentTime}
          </span>
        </div>
      </section>

      <section className="panel rail-mood">
        <header className="panel-head">
          <h2 className="panel-title mood-title">
            <PastelIcon name="flower" size={19} />
            今日心情
          </h2>
          <span className="mood-status">
            {selectedMood?.label ?? '记录一下'}
          </span>
        </header>
        <div className="mood-options">
          {MOOD_OPTIONS.map((option) => {
            const active = moodQuery.data?.mood === option.value
            return (
              <button
                key={option.value}
                type="button"
                className={`mood-option${active ? ' active' : ''}`}
                aria-label={option.label}
                aria-pressed={active}
                disabled={setMood.isPending}
                onClick={() =>
                  setMood.mutate({ date: today, mood: option.value })
                }
              >
                <PastelIcon name={option.icon} size={32} />
                <span>{option.label}</span>
              </button>
            )
          })}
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

      <section className="panel rail-note">
        <header className="panel-head">
          <div className="rail-eyebrow rail-icon-label">
            <PastelIcon name="edit" size={16} />
            QUICK NOTE
          </div>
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
        <div className="note-autosave">草稿自动保存到本地</div>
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
