import { useMemo, useRef, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import {
  ArrowUpRight,
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Download,
  RotateCcw,
} from 'lucide-react'
import type { ReviewMetric, ReviewPeriod } from '@workbeach/shared'
import { formatDate, shiftDate } from '../../lib/date'
import { AntVChart } from './components/AntVChart'
import { DayDetailDrawer } from './components/DayDetailDrawer'
import { FocusDrilldown } from './components/FocusDrilldown'
import { ReviewPeriodPicker } from './components/ReviewPeriodPicker'
import { useReviewFocus, useReviewHealth, useReviewHeatmap, useReviewOverview, useReviewTasks } from './hooks'
import {
  buildSleepChartData,
  customDayCount,
  formatDelta,
  formatMinutes,
  formatRangeLabel,
  isCurrentPeriod,
  normalizeCustomRange,
  resetCurrentLabel,
  resolveReviewRange,
  shiftReviewAnchor,
  stepPeriodLabel,
} from './logic'
import { CHART_COLORS, focusTopicSpec, focusTrendSpec, habitRateSpec, heatmapSpec, moodDonutSpec, sleepComboSpec, SLOT_LABELS, weightLineSpec } from './specs'
import './review.css'

const PERIODS: { value: ReviewPeriod; label: string }[] = [
  { value: 'week', label: '周' },
  { value: 'month', label: '月' },
  { value: 'year', label: '年' },
  { value: 'custom', label: '自定义' },
]

const METRIC_TARGETS: Record<ReviewMetric['key'], string> = {
  focusMinutes: 'review-focus',
  taskRate: 'review-tasks',
  healthRate: 'review-health',
  moodDays: 'review-health',
  noteCount: 'review-tasks',
  activeDays: 'review-heatmap',
}

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/

function isReviewPeriod(value: string): value is ReviewPeriod {
  return PERIODS.some((item) => item.value === value)
}

export function ReviewPage() {
  const today = formatDate(new Date())
  const [searchParams, setSearchParams] = useSearchParams()
  const rawPeriod = searchParams.get('period') ?? 'week'
  const period: ReviewPeriod = isReviewPeriod(rawPeriod) ? rawPeriod : 'week'
  const rawAnchor = searchParams.get('date')
  const anchor = rawAnchor && DATE_PATTERN.test(rawAnchor) ? rawAnchor : today
  const rawFrom = searchParams.get('from')
  const rawTo = searchParams.get('to')
  const customFrom = rawFrom && DATE_PATTERN.test(rawFrom) ? rawFrom : shiftDate(today, -6)
  const customTo = rawTo && DATE_PATTERN.test(rawTo) ? rawTo : today

  // 分享链接里的非法区间（单日、起晚于止）在此自愈，保证至少 2 天且不改 URL
  const custom = useMemo(
    () => normalizeCustomRange(customFrom, customTo, 'from'),
    [customFrom, customTo],
  )
  const range = useMemo(
    () => resolveReviewRange(period, anchor, custom.from, custom.to),
    [period, anchor, custom.from, custom.to],
  )
  const [heatYearOverride, setHeatYearOverride] = useState<number | null>(null)
  const heatYear = heatYearOverride ?? Number(range.from.slice(0, 4))
  const [selectedDay, setSelectedDay] = useState<string | null>(null)
  const [focusDate, setFocusDate] = useState<string | null>(null)
  const [focusTopic, setFocusTopic] = useState<string | null>(null)
  const [copied, setCopied] = useState(false)
  const [exporting, setExporting] = useState(false)
  const exportRef = useRef<HTMLDivElement>(null)

  const overview = useReviewOverview(range)
  const focus = useReviewFocus(range)
  const tasks = useReviewTasks(range)
  const health = useReviewHealth(range)
  const heatmap = useReviewHeatmap(heatYear)

  function updateParams(patch: Record<string, string | null>) {
    const next = new URLSearchParams(searchParams)
    for (const [key, value] of Object.entries(patch)) {
      if (value === null) next.delete(key)
      else next.set(key, value)
    }
    setSearchParams(next, { replace: true })
  }

  function changePeriod(nextPeriod: ReviewPeriod) {
    setFocusDate(null)
    setFocusTopic(null)
    if (nextPeriod === 'custom') {
      updateParams({ period: 'custom', from: shiftDate(today, -6), to: today, date: null })
    } else {
      updateParams({ period: nextPeriod, date: anchor, from: null, to: null })
    }
  }

  function step(direction: -1 | 1) {
    setFocusDate(null)
    setFocusTopic(null)
    if (period === 'custom') {
      const shift = customDayCount(custom.from, custom.to) * direction
      updateParams({ from: shiftDate(custom.from, shift), to: shiftDate(custom.to, shift) })
    } else {
      updateParams({ date: shiftReviewAnchor(period, anchor, direction) })
    }
  }

  function goToday() {
    updateParams(
      period === 'custom'
        ? { from: shiftDate(today, -6), to: today }
        : { date: today },
    )
  }

  async function handleShare() {
    const url = window.location.href
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
    } catch {
      window.prompt('复制分享链接', url)
    }
  }

  async function handleExport() {
    if (!exportRef.current || exporting) return
    setExporting(true)
    try {
      const { toPng } = await import('html-to-image')
      const dataUrl = await toPng(exportRef.current, {
        backgroundColor: '#f8f4ed',
        pixelRatio: 2,
        filter: (node) =>
          !(node instanceof HTMLElement && node.classList.contains('review-no-export')),
      })
      const link = document.createElement('a')
      link.href = dataUrl
      link.download = `统计复盘-${range.from}_${range.to}.png`
      link.click()
    } finally {
      setExporting(false)
    }
  }

  const focusData = focus.data
  const taskData = tasks.data
  const healthData = health.data
  const sleepChartData = useMemo(
    () => (healthData ? buildSleepChartData(healthData.sleepSeries, period) : []),
    [healthData, period],
  )
  const hasSleepRecord = sleepChartData.some(
    (item) => item.hours !== null || item.sleepTime || item.wakeTime,
  )
  const heatmapData = heatmap.data
  const overviewCards = overview.data?.cards ?? []

  return (
    <div className="review-page">
      <header className="review-header">
        <div>
          <p className="review-eyebrow">05 / EFFICIENCY · 统计复盘</p>
          <h1 className="review-title">统计复盘</h1>
          <p className="review-subtitle">
            {formatRangeLabel(range)} · 上周期 {formatRangeLabel({ ...range, from: range.previousFrom, to: range.previousTo })}
          </p>
        </div>
        <div className="review-actions review-no-export">
          <button type="button" className="review-action-btn" onClick={handleShare}>
            {copied ? <Check size={15} strokeWidth={1.8} /> : <Copy size={15} strokeWidth={1.8} />}
            {copied ? '已复制链接' : '分享链接'}
          </button>
          <button type="button" className="review-action-btn" onClick={handleExport} disabled={exporting}>
            <Download size={15} strokeWidth={1.8} />
            {exporting ? '导出中…' : '导出 PNG'}
          </button>
        </div>
      </header>

      <div className="review-toolbar review-no-export">
        <div className="review-period-switch" role="group" aria-label="时间维度">
          {PERIODS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={period === item.value ? 'is-active' : ''}
              onClick={() => changePeriod(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>
        <div className="review-nav">
          <button
            type="button"
            className="review-icon-btn"
            onClick={() => step(-1)}
            aria-label={stepPeriodLabel(period, -1)}
          >
            <ChevronLeft size={16} strokeWidth={1.8} />
          </button>
          {period === 'custom' ? (
            <div className="review-custom-dates">
              <input
                type="date"
                aria-label="开始日期"
                value={custom.from}
                max={shiftDate(custom.to, -1)}
                onChange={(event) => {
                  if (!event.target.value) return
                  const next = normalizeCustomRange(event.target.value, custom.to, 'from')
                  setFocusDate(null)
                  setFocusTopic(null)
                  updateParams({ from: next.from, to: next.to })
                }}
              />
              <span>~</span>
              <input
                type="date"
                aria-label="结束日期"
                value={custom.to}
                min={shiftDate(custom.from, 1)}
                onChange={(event) => {
                  if (!event.target.value) return
                  const next = normalizeCustomRange(custom.from, event.target.value, 'to')
                  setFocusDate(null)
                  setFocusTopic(null)
                  updateParams({ from: next.from, to: next.to })
                }}
              />
              <span className="review-custom-hint">
                共 {customDayCount(custom.from, custom.to)} 天 · 上周期等长
              </span>
            </div>
          ) : (
            <ReviewPeriodPicker
              period={period}
              range={range}
              today={today}
              onSelect={(nextAnchor) => {
                setFocusDate(null)
                setFocusTopic(null)
                updateParams({ date: nextAnchor })
              }}
            />
          )}
          <button
            type="button"
            className="review-icon-btn"
            onClick={() => step(1)}
            aria-label={stepPeriodLabel(period, 1)}
          >
            <ChevronRight size={16} strokeWidth={1.8} />
          </button>
          {!isCurrentPeriod(period, range, today) && (
            <button type="button" className="review-today-btn" onClick={goToday}>
              <RotateCcw size={14} strokeWidth={1.8} />
              {resetCurrentLabel(period)}
            </button>
          )}
        </div>
      </div>

      <div className="review-export-root" ref={exportRef}>
        <section className="review-metrics" aria-label="总览指标">
          {overviewCards.map((card) => (
            <button
              key={card.key}
              type="button"
              className="review-metric-card"
              onClick={() => document.getElementById(METRIC_TARGETS[card.key])?.scrollIntoView({ behavior: 'smooth' })}
            >
              <span className="review-metric-label">{card.label}</span>
              <span className="review-metric-value">
                {card.value}{card.unit === '%' ? '%' : <small>{card.unit}</small>}
              </span>
              <span className="review-metric-foot">
                <span className={`review-delta ${card.diff !== null && card.diff > 0 ? 'is-up' : ''}`}>
                  {formatDelta(card)}
                </span>
                <span className="review-metric-prev">
                  {card.previous === null ? '上周期无数据' : `上周期 ${card.previous}${card.unit}`}
                </span>
              </span>
            </button>
          ))}
        </section>

        <section id="review-focus" className="review-panel">
          <div className="review-panel-head">
            <div>
              <p className="review-panel-eyebrow">01 · 专注</p>
              <h2>专注趋势与主题分布</h2>
            </div>
            <Link className="review-panel-link" to="/learning">去专注 <ArrowUpRight size={14} strokeWidth={1.8} /></Link>
          </div>
          {focusData && (focusData.sessionCount === 0 && focusData.abandonedCount === 0) ? (
            <p className="review-empty">这段时间还没有专注记录</p>
          ) : focusData ? (
            <>
              <div className="review-stat-row">
                <span>总时长 <b>{formatMinutes(focusData.totalMinutes)}</b></span>
                <span>完成番茄 <b>{focusData.sessionCount}</b></span>
                <span>放弃 <b>{focusData.abandonedCount}</b>（不计时长）</span>
                <span>连续专注 <b>{focusData.streakDays}</b> 天</span>
              </div>
              <div className="review-chart-grid">
                <div className="review-chart-box">
                  <h3>{range.period === 'year' ? '按月专注时长' : '每日专注时长'}</h3>
                  <AntVChart
                    spec={focusTrendSpec(focusData.byDate, range.period)}
                    height={220}
                    onDatumClick={(datum) => {
                      setFocusDate(String(datum.date))
                      setFocusTopic(null)
                    }}
                  />
                </div>
                <div className="review-chart-box">
                  <h3>主题时间分布（按名称快照）</h3>
                  {focusData.byTopic.length === 0 ? (
                    <p className="review-empty">暂无主题数据</p>
                  ) : (
                    <AntVChart
                      spec={focusTopicSpec(focusData.byTopic)}
                      height={220}
                      onDatumClick={(datum) => {
                        setFocusTopic(String(datum.topicName))
                        setFocusDate(null)
                      }}
                    />
                  )}
                </div>
              </div>
              <div className="review-slot-row">
                {focusData.bySlot.map((slot) => (
                  <div key={slot.slot} className="review-slot-item">
                    <span>{SLOT_LABELS[slot.slot]}</span>
                    <b>{formatMinutes(slot.minutes)} · {slot.count} 次</b>
                  </div>
                ))}
              </div>
              <FocusDrilldown
                from={range.from}
                to={range.to}
                dateFilter={focusDate}
                topicFilter={focusTopic}
                onClear={() => { setFocusDate(null); setFocusTopic(null) }}
              />
            </>
          ) : <p className="review-muted">加载中…</p>}
        </section>

        <section id="review-tasks" className="review-panel">
          <div className="review-panel-head">
            <div>
              <p className="review-panel-eyebrow">02 · 任务与目标</p>
              <h2>任务完成率与年度目标</h2>
            </div>
            <Link className="review-panel-link" to="/calendar/goals">年度目标 <ArrowUpRight size={14} strokeWidth={1.8} /></Link>
          </div>
          {taskData && taskData.total === 0 && !taskData.annualGoal ? (
            <p className="review-empty">这段时间还没有任务记录</p>
          ) : taskData ? (
            <>
              <div className="review-stat-row">
                <span>总任务 <b>{taskData.total}</b></span>
                <span>已完成 <b>{taskData.done}</b></span>
                <span>完成率 <b>{taskData.rate}%</b></span>
              </div>
              <div className="review-bars has-bg">
                {taskData.byCategory.map((item) => (
                  <div key={item.category} className="review-bar-row">
                    <span className="review-bar-label">{item.category === 'study' ? '学习任务' : '工作任务'}</span>
                    <div className="review-bar-track"><div className="review-bar-fill" style={{ width: `${item.rate}%` }} /></div>
                    <span className="review-bar-value">{item.done}/{item.total} · {item.rate}%</span>
                  </div>
                ))}
                {taskData.byCycle.map((item) => (
                  <div key={item.cycle} className="review-bar-row">
                    <span className="review-bar-label">{item.cycle === 'day' ? '日任务' : item.cycle === 'week' ? '周任务' : '月任务'}</span>
                    <div className="review-bar-track"><div className="review-bar-fill is-soft" style={{ width: `${item.rate}%` }} /></div>
                    <span className="review-bar-value">{item.done}/{item.total} · {item.rate}%</span>
                  </div>
                ))}
                {taskData.annualGoal && (
                  <div className="review-bar-row">
                    <span className="review-bar-label">{taskData.annualGoal.year} 年度清单</span>
                    <div className="review-bar-track"><div className="review-bar-fill is-accent" style={{ width: `${taskData.annualGoal.rate}%` }} /></div>
                    <span className="review-bar-value">{taskData.annualGoal.done}/{taskData.annualGoal.total} · {taskData.annualGoal.rate}%</span>
                  </div>
                )}
              </div>
            </>
          ) : <p className="review-muted">加载中…</p>}
        </section>

        <section id="review-health" className="review-panel">
          <div className="review-panel-head">
            <div>
              <p className="review-panel-eyebrow">03 · 健康与心情</p>
              <h2>习惯节奏与情绪分布</h2>
            </div>
            <Link className="review-panel-link" to="/health">去健康 <ArrowUpRight size={14} strokeWidth={1.8} /></Link>
          </div>
          {healthData && healthData.daysCovered === 0 && healthData.moodDistribution.every((item) => item.count === 0) && !healthData.weightSeries.length && !hasSleepRecord ? (
            <p className="review-empty">这段时间还没有打卡或心情记录</p>
          ) : healthData ? (
            <>
              <div className="review-stat-row">
                <span>统计天数 <b>{healthData.totalDays}</b>（有打卡 {healthData.daysCovered} 天）</span>
                <span>健康完成率 <b>{healthData.rate}%</b>（{healthData.done}/{healthData.totalPossible}）</span>
                <span>未打卡日按未完成计</span>
              </div>
              <div className="review-chart-grid">
                <div className="review-chart-box">
                  <h3>习惯完成率</h3>
                  <AntVChart spec={habitRateSpec(healthData.byHabit)} height={240} />
                </div>
                <div className="review-chart-box">
                  <h3>心情分布</h3>
                  <AntVChart spec={moodDonutSpec(healthData.moodDistribution)} height={240} />
                </div>
              </div>
              <div className="review-chart-grid">
                <div className="review-chart-box">
                  <h3>睡眠时长</h3>
                  {hasSleepRecord ? (
                    <AntVChart spec={sleepComboSpec(sleepChartData)} height={220} />
                  ) : (
                    <p className="review-empty">暂无睡眠时长与入睡/起床打卡记录</p>
                  )}
                </div>
                <div className="review-chart-box">
                  <h3>体重变化</h3>
                  {healthData.weightSeries.length === 0 ? (
                    <p className="review-empty">暂无称重记录</p>
                  ) : (
                    <AntVChart spec={weightLineSpec(healthData.weightSeries)} height={180} />
                  )}
                </div>
              </div>
              {healthData.reasons.length > 0 && (
                <div className="review-reasons">
                  <h3>未完成原因</h3>
                  <ul>
                    {healthData.reasons.slice(0, 8).map((item) => (
                      <li key={item.reason}><span>{item.reason}</span><b>{item.count} 次</b></li>
                    ))}
                  </ul>
                </div>
              )}
            </>
          ) : <p className="review-muted">加载中…</p>}
        </section>

        <section id="review-heatmap" className="review-panel">
          <div className="review-panel-head">
            <div>
              <p className="review-panel-eyebrow">04 · 年度活跃度</p>
              <h2>{heatYear} 年热力图</h2>
            </div>
            <div className="review-heatmap-controls review-no-export">
              <select
                aria-label="选择热力图年份"
                value={heatYear}
                onChange={(event) => setHeatYearOverride(Number(event.target.value))}
              >
                {Array.from({ length: 5 }, (_, index) => Number(range.from.slice(0, 4)) - index).map((year) => (
                  <option key={year} value={year}>{year} 年</option>
                ))}
              </select>
              <button type="button" className="review-link-btn" onClick={() => setHeatYearOverride(null)}>跟随时间维度</button>
            </div>
          </div>
          {heatmapData && heatmapData.activeDays === 0 ? (
            <p className="review-empty">{heatYear} 年还没有活跃记录</p>
          ) : heatmapData ? (
            <>
              <div className="review-stat-row">
                <span>活跃天数 <b>{heatmapData.activeDays}</b> 天</span>
                <span>年度专注 <b>{formatMinutes(heatmapData.totalFocusMinutes)}</b></span>
                <span>点击任意格子查看当日小结</span>
              </div>
              <div className="review-heatmap-box">
                <AntVChart
                  spec={heatmapSpec(heatmapData.days)}
                  height={188}
                  onDatumClick={(datum) => setSelectedDay(String(datum.date))}
                />
                <div className="review-heat-legend">
                  <span>不活跃</span>
                  {CHART_COLORS.heat.map((color, index) => (
                    <i key={index} style={{ background: color }} aria-hidden="true" />
                  ))}
                  <span>活跃</span>
                </div>
              </div>
            </>
          ) : <p className="review-muted">加载中…</p>}
        </section>
      </div>

      <DayDetailDrawer date={selectedDay} onClose={() => setSelectedDay(null)} />
    </div>
  )
}
