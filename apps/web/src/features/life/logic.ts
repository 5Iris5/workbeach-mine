import type { LifeCard, Schedule } from '@workbeach/shared'
import { formatDate } from '../../lib/date'

const WEEKDAYS = ['日', '一', '二', '三', '四', '五', '六']

export interface TimelineDay {
  date: string
  monthDay: string
  weekday: string
  isToday: boolean
  items: Schedule[]
}

function parseDayKey(key: string): Date {
  const [year, month, day] = key.split('-').map(Number)
  return new Date(year, month - 1, day)
}

/** 卡片上的年月日展示，如 2026年12月19日 */
export function formatCardDate(date: string): string {
  const parsed = parseDayKey(date)
  if (Number.isNaN(parsed.getTime())) return date
  return `${parsed.getFullYear()}年${parsed.getMonth() + 1}月${parsed.getDate()}日`
}

export function weekdayLabel(date: string): string {
  const parsed = parseDayKey(date)
  if (Number.isNaN(parsed.getTime())) return ''
  return `星期${WEEKDAYS[parsed.getDay()]}`
}

/** 按天分组并由近到远排列；今天节点始终置顶，即使当天没有安排 */
export function groupSchedulesByDay(schedules: Schedule[], today: string): TimelineDay[] {
  const byDate = new Map<string, Schedule[]>()
  for (const item of schedules) {
    const list = byDate.get(item.date) ?? []
    list.push(item)
    byDate.set(item.date, list)
  }
  byDate.set(today, byDate.get(today) ?? [])

  return [...byDate.keys()]
    .sort((a, b) => b.localeCompare(a))
    .map((date) => {
      const parsed = parseDayKey(date)
      const items = (byDate.get(date) ?? []).sort((a, b) => {
        const aTime = a.allDay ? '' : a.startTime ?? '99:99'
        const bTime = b.allDay ? '' : b.startTime ?? '99:99'
        return aTime.localeCompare(bTime) || a.createdAt.localeCompare(b.createdAt)
      })
      return {
        date,
        monthDay: `${parsed.getMonth() + 1}月${parsed.getDate()}日`,
        weekday: `星期${WEEKDAYS[parsed.getDay()]}`,
        isToday: date === today,
        items,
      }
    })
}

export function collectTags(cards: LifeCard[]): string[] {
  const counts = new Map<string, number>()
  for (const card of cards) {
    for (const tag of card.tags ?? []) {
      counts.set(tag, (counts.get(tag) ?? 0) + 1)
    }
  }
  return [...counts.entries()]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0], 'zh-CN'))
    .map(([tag]) => tag)
}

export function stripHtml(html: string): string {
  return html
    .replace(/<[^>]*>/g, ' ')
    .replace(/&nbsp;/g, ' ')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/\s+/g, ' ')
    .trim()
}

/** 本地图片上传压缩：最长边 1200px，JPEG 0.8，白底避免透明通道变黑 */
export function compressImage(
  file: File,
  maxSide = 1200,
  quality = 0.8,
): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const src = String(reader.result)
      const image = new Image()
      image.onerror = () => reject(new Error('图片解析失败'))
      image.onload = () => {
        const scale = Math.min(1, maxSide / Math.max(image.width, image.height))
        const width = Math.max(1, Math.round(image.width * scale))
        const height = Math.max(1, Math.round(image.height * scale))
        const canvas = document.createElement('canvas')
        canvas.width = width
        canvas.height = height
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('浏览器不支持图片压缩'))
          return
        }
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, width, height)
        ctx.drawImage(image, 0, 0, width, height)
        resolve(canvas.toDataURL('image/jpeg', quality))
      }
      image.src = src
    }
    reader.readAsDataURL(file)
  })
}

/** 轻量清理：移除脚本与内联事件属性，保留富文本排版标签 */
export function sanitizeHtml(html: string): string {
  return html
    .replace(/<script[\s\S]*?<\/script>/gi, '')
    .replace(/<style[\s\S]*?<\/style>/gi, '')
    .replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
}

export function todayIsoDate(): string {
  return formatDate(new Date())
}
