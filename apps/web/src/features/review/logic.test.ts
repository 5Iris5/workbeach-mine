import { describe, expect, it } from 'vitest'
import type { ReviewMetric } from '@workbeach/shared'
import {
  aggregateFocusByMonth,
  buildMonthOptions,
  buildSleepChartData,
  buildWeekOptions,
  buildYearOptions,
  clockToNoonOffset,
  compactRangeLabel,
  customDayCount,
  formatDelta,
  formatMinutes,
  formatPeriodLabel,
  formatRangeLabel,
  heatmapMonthLabels,
  isCurrentPeriod,
  noonOffsetToClock,
  normalizeCustomRange,
  resetCurrentLabel,
  resolveReviewRange,
  shiftReviewAnchor,
  stepPeriodLabel,
  weekdayLabel,
} from './logic'

function metric(partial: Partial<ReviewMetric>): ReviewMetric {
  return {
    key: 'focusMinutes',
    label: '专注时长',
    value: 100,
    unit: 'm',
    isRate: false,
    previous: 80,
    diff: 20,
    percent: 25,
    ...partial,
  }
}

describe('resolveReviewRange', () => {
  it('周维度按周一至周日并给出上一周', () => {
    const range = resolveReviewRange('week', '2026-12-23')
    expect(range).toMatchObject({
      from: '2026-12-21',
      to: '2026-12-27',
      previousFrom: '2026-12-14',
      previousTo: '2026-12-20',
    })
  })

  it('月维度给出上一个自然月', () => {
    const range = resolveReviewRange('month', '2026-03-10')
    expect(range).toMatchObject({
      from: '2026-03-01',
      to: '2026-03-31',
      previousFrom: '2026-02-01',
      previousTo: '2026-02-28',
    })
  })

  it('年维度给出上一年', () => {
    const range = resolveReviewRange('year', '2026-05-01')
    expect(range).toMatchObject({
      from: '2026-01-01',
      to: '2026-12-31',
      previousFrom: '2025-01-01',
      previousTo: '2025-12-31',
    })
  })

  it('自定义区间按等长向前平移', () => {
    const range = resolveReviewRange('custom', '2026-12-24', '2026-12-10', '2026-12-19')
    expect(range).toMatchObject({
      from: '2026-12-10',
      to: '2026-12-19',
      previousFrom: '2026-11-30',
      previousTo: '2026-12-09',
    })
  })
})

describe('shiftReviewAnchor', () => {
  it('按维度前/后翻一个周期', () => {
    expect(shiftReviewAnchor('week', '2026-12-23', -1)).toBe('2026-12-16')
    expect(shiftReviewAnchor('month', '2026-03-10', -1)).toBe('2026-02-01')
    expect(shiftReviewAnchor('year', '2026-05-01', 1)).toBe('2027-01-01')
  })
})

describe('formatters', () => {
  it('环比：比率类显示百分点，计数类显示百分比，无基线显示 —', () => {
    expect(formatDelta(metric({ isRate: true, diff: 12.5 }))).toBe('+12.5 pp')
    expect(formatDelta(metric({ isRate: true, diff: -3 }))).toBe('-3 pp')
    expect(formatDelta(metric({ isRate: false, percent: 25 }))).toBe('+25%')
    expect(formatDelta(metric({ diff: null, percent: null }))).toBe('—')
    expect(formatDelta(metric({ diff: 10, percent: null }))).toBe('—')
  })

  it('时长与区间文案', () => {
    expect(formatMinutes(0)).toBe('0m')
    expect(formatMinutes(25)).toBe('25m')
    expect(formatMinutes(125)).toBe('2h 5m')
    expect(formatRangeLabel(resolveReviewRange('week', '2026-12-23'))).toBe('2026-12-21 ~ 2026-12-27')
  })

  it('年维度按自然月聚合专注点', () => {
    const result = aggregateFocusByMonth([
      { date: '2026-01-05', minutes: 25, sessions: 1, abandoned: 0 },
      { date: '2026-01-12', minutes: 50, sessions: 2, abandoned: 1 },
      { date: '2026-02-03', minutes: 25, sessions: 1, abandoned: 0 },
    ])
    expect(result).toEqual([
      { date: '2026-01-01', minutes: 75, sessions: 3, abandoned: 1 },
      { date: '2026-02-01', minutes: 25, sessions: 1, abandoned: 0 },
    ])
  })

  it('睡眠时刻以中午 12:00 为 0 点连续展开，避免跨午夜倒挂', () => {
    expect(clockToNoonOffset('23:30')).toBe(11.5)
    expect(clockToNoonOffset('07:00')).toBe(19)
    expect(clockToNoonOffset('12:00')).toBe(0)
    expect(clockToNoonOffset(null)).toBeNull()
    expect(noonOffsetToClock(11.5)).toBe('23:30')
    expect(noonOffsetToClock(19)).toBe('07:00')
    expect(noonOffsetToClock(0)).toBe('12:00')
  })

  it('睡眠卡片周/月按日、年按月对非空值求平均', () => {
    const series = [
      { date: '2026-12-23', hours: 7.5, sleepTime: '23:30', wakeTime: '07:00' },
      { date: '2026-12-24', hours: null, sleepTime: '00:30', wakeTime: null },
      { date: '2027-01-05', hours: 8, sleepTime: '23:00', wakeTime: '07:00' },
    ]
    const weekly = buildSleepChartData(series.slice(0, 2), 'week')
    expect(weekly).toEqual([
      {
        label: '12-23', date: '2026-12-23', hours: 7.5,
        sleepTime: '23:30', wakeTime: '07:00', sleepOffset: 11.5, wakeOffset: 19,
      },
      {
        label: '12-24', date: '2026-12-24', hours: null,
        sleepTime: '00:30', wakeTime: null, sleepOffset: 12.5, wakeOffset: null,
      },
    ])
    const yearly = buildSleepChartData(series, 'year')
    expect(yearly).toEqual([
      {
        label: '2026-12', date: '2026-12-01', hours: 7.5,
        sleepTime: '00:00', wakeTime: '07:00', sleepOffset: 12, wakeOffset: 19,
      },
      {
        label: '2027-01', date: '2027-01-01', hours: 8,
        sleepTime: '23:00', wakeTime: '07:00', sleepOffset: 11, wakeOffset: 19,
      },
    ])
  })
})

describe('周期选择器口径', () => {
  const today = '2026-12-24'

  it('区间紧凑文案同年省略第二个年份，跨年保留', () => {
    expect(compactRangeLabel('2026-12-21', '2026-12-27')).toBe('2026/12/21 – 12/27')
    expect(compactRangeLabel('2026-12-28', '2027-01-03')).toBe('2026/12/28 – 2027/01/03')
  })

  it('标签只在当前周期带「本周/本月/今年」', () => {
    expect(formatPeriodLabel('week', resolveReviewRange('week', today), today)).toBe('2026/12/21 – 12/27 · 本周')
    expect(formatPeriodLabel('week', resolveReviewRange('week', '2026-12-10'), today)).toBe('2026/12/07 – 12/13')
    expect(formatPeriodLabel('month', resolveReviewRange('month', today), today)).toBe('2026 年 12 月 · 本月')
    expect(formatPeriodLabel('month', resolveReviewRange('month', '2026-11-10'), today)).toBe('2026 年 11 月')
    expect(formatPeriodLabel('year', resolveReviewRange('year', today), today)).toBe('2026 年 · 今年')
    expect(formatPeriodLabel('year', resolveReviewRange('year', '2025-06-01'), today)).toBe('2025 年')
  })

  it('周下拉固定最近 6 周，锚点为各周首日', () => {
    const options = buildWeekOptions(today)
    expect(options).toHaveLength(6)
    expect(options[0]).toMatchObject({ key: '2026-12-21', label: '2026/12/21 – 12/27', hint: '本周' })
    expect(options[1]).toMatchObject({ key: '2026-12-14', hint: '上周' })
    expect(options[5].key).toBe('2026-11-16')
    expect(options[2].hint).toBeUndefined()
  })

  it('月面板 12 格锚点为月初，年下拉近 10 年', () => {
    const months = buildMonthOptions(2027)
    expect(months).toHaveLength(12)
    expect(months[0]).toEqual({ key: '2027-01-01', label: '1月' })
    expect(months[11]).toEqual({ key: '2027-12-01', label: '12月' })
    const years = buildYearOptions(today)
    expect(years).toHaveLength(10)
    expect(years[0]).toMatchObject({ key: '2026-01-01', label: '2026 年', hint: '今年' })
    expect(years[9].key).toBe('2017-01-01')
  })

  it('自定义至少 2 天：单日与倒置都自动修正到改动端', () => {
    expect(normalizeCustomRange('2026-12-24', '2026-12-24', 'from')).toEqual({
      from: '2026-12-24', to: '2026-12-25',
    })
    expect(normalizeCustomRange('2026-12-24', '2026-12-24', 'to')).toEqual({
      from: '2026-12-23', to: '2026-12-24',
    })
    expect(normalizeCustomRange('2026-12-30', '2026-12-24', 'from')).toEqual({
      from: '2026-12-30', to: '2026-12-31',
    })
    expect(normalizeCustomRange('2026-12-30', '2026-12-20', 'to')).toEqual({
      from: '2026-12-19', to: '2026-12-20',
    })
    expect(normalizeCustomRange('2026-12-18', '2026-12-24', 'from')).toEqual({
      from: '2026-12-18', to: '2026-12-24',
    })
    expect(customDayCount('2026-12-18', '2026-12-24')).toBe(7)
  })

  it('当前周期判断与周期化文案', () => {
    expect(isCurrentPeriod('week', resolveReviewRange('week', today), today)).toBe(true)
    expect(isCurrentPeriod('month', resolveReviewRange('month', '2026-11-10'), today)).toBe(false)
    expect(isCurrentPeriod('custom', resolveReviewRange('custom', today, '2026-12-18', today), today)).toBe(true)
    expect(isCurrentPeriod('custom', resolveReviewRange('custom', today, '2026-12-01', '2026-12-10'), today)).toBe(false)
    expect(resetCurrentLabel('week')).toBe('回到本周')
    expect(resetCurrentLabel('month')).toBe('回到本月')
    expect(resetCurrentLabel('year')).toBe('回到今年')
    expect(resetCurrentLabel('custom')).toBe('最近 7 天')
    expect(stepPeriodLabel('week', -1)).toBe('上一周')
    expect(stepPeriodLabel('year', 1)).toBe('下一年')
    expect(stepPeriodLabel('custom', 1)).toBe('下一区间')
  })
})

describe('热力图日期与月份轴', () => {
  it('hover 标题用的中文星期标签', () => {
    expect(weekdayLabel('2026-12-21')).toBe('周一')
    expect(weekdayLabel('2026-12-27')).toBe('周日')
    expect(weekdayLabel('2026-01-01')).toBe('周四')
  })

  it('月份轴按每月 1 号所在周列生成 12 个标签', () => {
    const days = Array.from({ length: 365 }, (_, index) => {
      const d = new Date(2026, 0, 1 + index)
      return { date: `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}` }
    })
    const labels = heatmapMonthLabels(days)
    expect(Object.keys(labels)).toHaveLength(12)
    expect(labels[0]).toBe('1月')
    expect(labels[5]).toBe('2月')
    expect(Object.values(labels)).toEqual([
      '1月', '2月', '3月', '4月', '5月', '6月', '7月', '8月', '9月', '10月', '11月', '12月',
    ])
    expect(heatmapMonthLabels([])).toEqual({})
  })
})
