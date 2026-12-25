import { describe, expect, it } from 'vitest'
import { navGroups, settingsItem } from './navigation'

describe('navigation', () => {
  it('contains the five groups from the design', () => {
    expect(navGroups.map((group) => group.index)).toEqual([
      '01',
      '02',
      '03',
      '04',
      '05',
    ])
  })

  it('puts 专注 before 日历 under Calendar', () => {
    const calendar = navGroups.find((group) => group.index === '02')
    expect(calendar?.label).toBe('Calendar')
    expect(calendar?.items.map((item) => item.label)).toEqual(['专注', '日历'])
  })

  it('puts Life before AUTOMATIC', () => {
    expect(navGroups[2]?.label).toBe('Life')
    expect(navGroups[3]?.label).toBe('AUTOMATIC')
  })

  it('turns 03 into Life with 健康, 生活 and 灵感', () => {
    const life = navGroups.find((group) => group.index === '03')
    expect(life?.label).toBe('Life')
    expect(life?.items.map((item) => item.label)).toEqual(['健康', '生活', '灵感'])
  })

  it('puts 记忆 after 知识库 under AUTOMATIC', () => {
    const automatic = navGroups.find((group) => group.index === '04')
    expect(automatic?.label).toBe('AUTOMATIC')
    expect(automatic?.items.map((item) => item.label)).toEqual([
      '自动化',
      '知识库',
      '记忆',
    ])
  })

  it('keeps only 统计复盘 under Efficiency', () => {
    const efficiency = navGroups.find((group) => group.index === '05')
    expect(efficiency?.label).toBe('Efficiency')
    expect(efficiency?.items.map((item) => item.label)).toEqual(['统计复盘'])
  })

  it('uses unique paths', () => {
    const paths = [...navGroups.flatMap((group) => group.items), settingsItem].map(
      (item) => item.path,
    )
    expect(new Set(paths).size).toBe(paths.length)
  })
})
