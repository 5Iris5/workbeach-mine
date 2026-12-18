import { describe, expect, it } from 'vitest'
import { HEALTH_HABIT_ID, type HabitCheckIn } from '@workbeach/shared'
import { buildMatrixExportData } from './exportMatrix'
import { monthDayKeys } from './logic'

function record(
  habitId: string,
  date: string,
  done: boolean,
): HabitCheckIn {
  return {
    id: `${habitId}-${date}`,
    habitId,
    date,
    done,
    createdAt: '2026-12-01T00:00:00.000Z',
    updatedAt: '2026-12-01T00:00:00.000Z',
    userId: 'local-user',
  }
}

describe('buildMatrixExportData', () => {
  it('按月份生成标题、文件名与全部习惯行列', () => {
    const dayKeys = monthDayKeys(2026, 12)
    const data = buildMatrixExportData(2026, 12, dayKeys, [], '2026-12-18')
    expect(data.title).toBe('月度习惯打卡矩阵 · 2026年12月')
    expect(data.fileName).toBe('习惯打卡矩阵_2026-12.png')
    expect(data.dayKeys).toHaveLength(31)
    expect(data.rows).toHaveLength(8)
    expect(data.rows[0].done).toHaveLength(31)
    expect(data.rows.every((row) => row.done.every((done) => !done))).toBe(true)
  })

  it('只把 done 的记录点亮，失败记录与未打卡一样留空', () => {
    const dayKeys = monthDayKeys(2026, 12)
    const data = buildMatrixExportData(
      2026,
      12,
      dayKeys,
      [
        record(HEALTH_HABIT_ID.footbath, '2026-12-01', true),
        record(HEALTH_HABIT_ID.sleep, '2026-12-01', false),
      ],
      '2026-12-18',
    )
    const footbath = data.rows.find((row) => row.name === '泡脚')!
    const sleep = data.rows.find((row) => row.name === '早睡')!
    expect(footbath.done[0]).toBe(true)
    expect(footbath.done[1]).toBe(false)
    expect(sleep.done[0]).toBe(false)
  })
})
