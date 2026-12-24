import type { G2Spec } from '@antv/g2'
import type {
  ReviewFocusDatePoint,
  ReviewFocusSlotPoint,
  ReviewFocusTopicPoint,
  ReviewHealthHabitPoint,
  ReviewHeatmapDay,
  ReviewPeriod,
  ReviewHealth,
} from '@workbeach/shared'
import { aggregateFocusByMonth, heatmapMonthLabels, noonOffsetToClock, weekdayLabel, type SleepChartDatum } from './logic'

export const CHART_COLORS = {
  accent: '#d2456b',
  muted: '#9a8e83',
  grid: '#ece4db',
  surface: '#fffdfa',
  series: ['#d2456b', '#a786db', '#639fff', '#99d167', '#e5a45c', '#5bb8b0', '#d99a4e'],
  mood: { laugh: '#e5a45c', meh: '#99d167', frown: '#639fff', worried: '#a786db' },
  heat: ['#f2ece5', '#f8e6eb', '#efbed0', '#e38eaa', '#d2456b'],
}

const X_AXIS = {
  labelFill: CHART_COLORS.muted,
  labelFontSize: 11,
  labelAutoHide: true,
  line: false,
  tick: false,
  title: false,
}

const Y_AXIS = {
  labelFill: CHART_COLORS.muted,
  labelFontSize: 11,
  line: false,
  tick: false,
  title: false,
  gridStroke: CHART_COLORS.grid,
  gridLineDash: [3, 3],
}

export function focusTrendSpec(
  points: ReviewFocusDatePoint[],
  period: ReviewPeriod,
): G2Spec {
  const source = period === 'year' ? aggregateFocusByMonth(points) : points
  const data = source.map((item) => ({
    label: period === 'year' ? item.date.slice(0, 7) : item.date.slice(5),
    date: item.date,
    minutes: item.minutes,
    sessions: item.sessions,
  }))
  return {
    type: 'interval',
    data,
    encode: { x: 'label', y: 'minutes' },
    scale: { y: { nice: true } },
    style: { fill: CHART_COLORS.accent, radiusTopLeft: 4, radiusTopRight: 4, maxWidth: 32 },
    axis: { x: X_AXIS, y: Y_AXIS },
    tooltip: {
      title: 'date',
      items: [
        { field: 'minutes', name: '专注时长' },
        { field: 'sessions', name: '完成番茄' },
      ],
    },
  }
}

export function focusTopicSpec(topics: ReviewFocusTopicPoint[]): G2Spec {
  return {
    type: 'interval',
    data: topics,
    encode: { x: 'topicName', y: 'minutes', color: 'topicName' },
    coordinate: { transform: [{ type: 'transpose' }] },
    scale: { color: { range: CHART_COLORS.series } },
    style: { radiusTopRight: 4, radiusBottomRight: 4, maxWidth: 22 },
    axis: { x: Y_AXIS, y: { ...X_AXIS, labelAutoHide: false } },
    legend: false,
    tooltip: {
      title: 'topicName',
      items: [
        { field: 'minutes', name: '专注时长' },
        { field: 'count', name: '番茄数' },
      ],
    },
  }
}

export function habitRateSpec(habits: ReviewHealthHabitPoint[]): G2Spec {
  return {
    type: 'interval',
    data: habits,
    encode: { x: 'name', y: 'rate', color: 'rate' },
    scale: {
      color: { type: 'linear', range: ['#f2ece5', CHART_COLORS.accent] },
      y: { domain: [0, 100], tickCount: 5 },
    },
    style: { radiusTopLeft: 4, radiusTopRight: 4, maxWidth: 28 },
    axis: {
      x: { ...X_AXIS, labelAutoHide: false },
      y: { ...Y_AXIS, labelFormatter: (v: number) => `${v}%` },
    },
    legend: false,
    tooltip: {
      title: 'name',
      items: [
        { field: 'rate', name: '完成率', valueFormatter: (v: number) => `${v}%` },
        { field: 'done', name: '完成天数' },
      ],
    },
  }
}

export function moodDonutSpec(distribution: ReviewHealth['moodDistribution']): G2Spec {
  const data = distribution.filter((item) => item.count > 0)
  return {
    type: 'interval',
    data,
    coordinate: { type: 'theta', innerRadius: 0.58 },
    transform: [{ type: 'stackY' }],
    encode: { y: 'count', color: 'mood' },
    scale: {
      color: {
        domain: ['laugh', 'meh', 'frown', 'worried'],
        range: [
          CHART_COLORS.mood.laugh,
          CHART_COLORS.mood.meh,
          CHART_COLORS.mood.frown,
          CHART_COLORS.mood.worried,
        ],
      },
    },
    style: { stroke: CHART_COLORS.surface, lineWidth: 2 },
    axis: false,
    legend: {
      color: {
        position: 'bottom',
        labelFill: CHART_COLORS.muted,
        labelFontSize: 11,
        labelFormatter: (value: string) =>
          ({ laugh: '开心', meh: '平静', frown: '难过', worried: '焦虑' })[value] ?? value,
      },
    },
    tooltip: {
      items: [
        { field: 'count', name: '天数' },
        { field: 'percent', name: '占比', valueFormatter: (v: number) => `${v}%` },
      ],
    },
  }
}

/** 睡眠卡片：柱状=有效时长(左轴)，两条不同颜色折线=入睡时间/起床时间(右轴，以中午 12:00 为 0 点) */
export function sleepComboSpec(data: SleepChartDatum[]): G2Spec {
  const barData = data
    .filter((item) => item.hours !== null)
    .map((item) => ({ ...item, series: '睡眠时长', hours: item.hours as number }))
  const sleepData = data
    .filter((item) => item.sleepOffset !== null)
    .map((item) => ({ ...item, series: '入睡时间', offset: item.sleepOffset as number }))
  const wakeData = data
    .filter((item) => item.wakeOffset !== null)
    .map((item) => ({ ...item, series: '起床时间', offset: item.wakeOffset as number }))
  const lineScaleY = { independent: true, domain: [0, 24], tickCount: 5 }
  const rightAxisY = {
    ...Y_AXIS,
    position: 'right',
    grid: false,
    labelFormatter: (v: number) => noonOffsetToClock(v),
  }
  return {
    type: 'view',
    scale: {
      x: { type: 'band', domain: data.map((item) => item.label) },
      color: {
        domain: ['睡眠时长', '入睡时间', '起床时间'],
        range: ['#a786db', '#e5a45c', '#639fff'],
      },
    },
    legend: {
      color: { position: 'bottom', labelFill: CHART_COLORS.muted, labelFontSize: 11 },
    },
    children: [
      {
        type: 'interval',
        data: barData,
        encode: { x: 'label', y: 'hours', color: 'series' },
        scale: { y: { nice: true, domainMin: 0 } },
        style: { radiusTopLeft: 4, radiusTopRight: 4, maxWidth: 24 },
        axis: {
          x: X_AXIS,
          y: { ...Y_AXIS, labelFormatter: (v: number) => `${v}h` },
        },
        tooltip: {
          title: 'date',
          items: [
            { field: 'hours', name: '睡眠时长', valueFormatter: (v: number) => `${v}h` },
          ],
        },
      },
      {
        type: 'line',
        data: sleepData,
        encode: { x: 'label', y: 'offset', color: 'series' },
        scale: { y: lineScaleY },
        style: { lineWidth: 2 },
        axis: { x: false, y: rightAxisY },
        tooltip: {
          title: 'date',
          items: [{ field: 'sleepTime', name: '入睡时间' }],
        },
      },
      {
        type: 'line',
        data: wakeData,
        encode: { x: 'label', y: 'offset', color: 'series' },
        scale: { y: lineScaleY },
        style: { lineWidth: 2 },
        axis: false,
        tooltip: {
          title: 'date',
          items: [{ field: 'wakeTime', name: '起床时间' }],
        },
      },
    ],
  }
}

export function weightLineSpec(
  series: { date: string; weightKg: number | null; afterExerciseWeightKg: number | null }[],
): G2Spec {
  const startData = series
    .filter((item) => item.weightKg !== null)
    .map((item) => ({ ...item, series: '起始体重', value: item.weightKg as number }))
  const afterData = series
    .filter((item) => item.afterExerciseWeightKg !== null)
    .map((item) => ({
      ...item,
      series: '运动后体重',
      value: item.afterExerciseWeightKg as number,
    }))
  const values = [...startData, ...afterData].map((item) => item.value)
  const low = values.length ? Math.min(...values) : 0
  const high = values.length ? Math.max(...values) : 1
  const pad = Math.max((high - low) * 0.2, 0.5)
  const yScale = {
    nice: true,
    zero: false,
    domain: [Number((low - pad).toFixed(1)), Number((high + pad).toFixed(1))],
  }
  return {
    type: 'view',
    scale: {
      x: { type: 'band', domain: series.map((item) => item.date) },
      color: {
        domain: ['起始体重', '运动后体重'],
        range: ['#639fff', '#e5a45c'],
      },
    },
    legend: {
      color: { position: 'bottom', labelFill: CHART_COLORS.muted, labelFontSize: 11 },
    },
    children: [
      {
        type: 'line',
        data: startData,
        encode: { x: 'date', y: 'value', color: 'series' },
        scale: { y: yScale },
        style: { lineWidth: 2, point: { r: 3 } },
        axis: {
          x: { ...X_AXIS, labelFormatter: (v: string) => v.slice(5) },
          y: { ...Y_AXIS, labelFormatter: (v: number) => `${v}kg` },
        },
        tooltip: {
          title: 'date',
          items: [
            { field: 'value', name: '起始体重', valueFormatter: (v: number) => `${v}kg` },
          ],
        },
      },
      {
        type: 'line',
        data: afterData,
        encode: { x: 'date', y: 'value', color: 'series' },
        scale: { y: yScale },
        style: { lineWidth: 2, point: { r: 3 } },
        axis: false,
        tooltip: {
          title: 'date',
          items: [
            { field: 'value', name: '运动后体重', valueFormatter: (v: number) => `${v}kg` },
          ],
        },
      },
    ],
  }
}

/** 年度活跃度热力图：AntV cell 图元，GitHub 风格按周 × 星期排布，底部月份轴 */
export function heatmapSpec(days: ReviewHeatmapDay[]): G2Spec {
  const first = days[0]
  const firstWeekday = first ? new Date(`${first.date}T00:00:00`).getDay() : 0
  const monthLabels = heatmapMonthLabels(days)
  const data = days.map((day, index) => ({
    ...day,
    week: Math.floor((index + firstWeekday) / 7),
    weekday: new Date(`${day.date}T00:00:00`).getDay(),
    dateLabel: `${day.date} ${weekdayLabel(day.date)}`,
  }))
  return {
    type: 'cell',
    data,
    encode: { x: 'week', y: 'weekday', color: 'level' },
    scale: {
      color: {
        type: 'ordinal',
        domain: [0, 1, 2, 3, 4],
        range: CHART_COLORS.heat,
      },
      x: { type: 'band', paddingInner: 0.16 },
      y: { type: 'band', paddingInner: 0.16 },
    },
    style: { inset: 1.5, radius: 3 },
    axis: {
      x: {
        ...X_AXIS,
        labelAutoHide: false,
        labelAutoRotate: false,
        labelFontSize: 12,
        // G2 默认 labelOpacity=0.45，显式置 1 才与图例文字同色（var(--text-muted)）
        labelOpacity: 1,
        labelFormatter: (v: string | number) => monthLabels[Number(v)] ?? '',
      },
      y: false,
    },
    legend: false,
    tooltip: {
      title: 'dateLabel',
      items: [
        { field: 'focusMinutes', name: '专注(分钟)' },
        { field: 'tasksDone', name: '完成任务' },
        { field: 'healthDone', name: '健康打卡' },
      ],
    },
  }
}

export const SLOT_LABELS: Record<ReviewFocusSlotPoint['slot'], string> = {
  morning: '上午 6-12',
  afternoon: '下午 12-18',
  evening: '晚间 18-6',
}
