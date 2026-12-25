import { describe, expect, it } from 'vitest'
import { DISPLAY_NAME_MAX, isAvatarImage, normalizeDisplayName } from './logic'

describe('个人设置', () => {
  it('显示名去空白、空值归 null、超长截断', () => {
    expect(normalizeDisplayName('  小明  ')).toBe('小明')
    expect(normalizeDisplayName('   ')).toBeNull()
    expect(normalizeDisplayName('')).toBeNull()
    expect(normalizeDisplayName('a'.repeat(60))).toHaveLength(DISPLAY_NAME_MAX)
  })

  it('仅允许 JPG/PNG/WebP 头像', () => {
    const file = (type: string) => new File(['x'], 'avatar', { type })
    expect(isAvatarImage(file('image/jpeg'))).toBe(true)
    expect(isAvatarImage(file('image/png'))).toBe(true)
    expect(isAvatarImage(file('image/webp'))).toBe(true)
    expect(isAvatarImage(file('image/gif'))).toBe(false)
    expect(isAvatarImage(file('application/pdf'))).toBe(false)
  })
})
