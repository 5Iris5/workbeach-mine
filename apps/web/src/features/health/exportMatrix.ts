import { HEALTH_HABITS, type HabitCheckIn } from '@workbeach/shared'

export interface MatrixExportRow {
  name: string
  done: boolean[]
}

export interface MatrixExportData {
  title: string
  fileName: string
  dayKeys: string[]
  today: string
  rows: MatrixExportRow[]
}

/** 导出数据与页面矩阵口径一致：done 为 true 才点亮，失败/未打卡都留空 */
export function buildMatrixExportData(
  year: number,
  month: number,
  dayKeys: string[],
  checkIns: HabitCheckIn[],
  today: string,
): MatrixExportData {
  const doneKeys = new Set(
    checkIns
      .filter((item) => item.done)
      .map((item) => `${item.habitId}|${item.date}`),
  )

  return {
    title: `月度习惯打卡矩阵 · ${year}年${month}月`,
    fileName: `习惯打卡矩阵_${year}-${String(month).padStart(2, '0')}.png`,
    dayKeys,
    today,
    rows: HEALTH_HABITS.map((habit) => ({
      name: habit.name,
      done: dayKeys.map((date) => doneKeys.has(`${habit.id}|${date}`)),
    })),
  }
}

const COLORS = {
  surface: '#fffdfa',
  text: '#4a4038',
  muted: '#9a8e83',
  accent: '#d2456b',
  surface2: '#f2ece5',
  border: '#ece4db',
  check: '#3f9c6d',
}

const FONT = '"PingFang SC", "Microsoft YaHei", "Hiragino Sans GB", sans-serif'

function roundRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  width: number,
  height: number,
  radius: number,
): void {
  ctx.beginPath()
  ctx.moveTo(x + radius, y)
  ctx.arcTo(x + width, y, x + width, y + height, radius)
  ctx.arcTo(x + width, y + height, x, y + height, radius)
  ctx.arcTo(x, y + height, x, y, radius)
  ctx.arcTo(x, y, x + width, y, radius)
  ctx.closePath()
}

function drawCheckIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
  radius: number,
): void {
  ctx.save()
  ctx.strokeStyle = COLORS.check
  ctx.lineWidth = 1.8
  ctx.beginPath()
  ctx.arc(cx, cy, radius, 0, Math.PI * 2)
  ctx.stroke()

  ctx.lineWidth = 2
  ctx.lineCap = 'round'
  ctx.lineJoin = 'round'
  ctx.beginPath()
  ctx.moveTo(cx - radius * 0.45, cy)
  ctx.lineTo(cx - radius * 0.1, cy + radius * 0.35)
  ctx.lineTo(cx + radius * 0.5, cy - radius * 0.35)
  ctx.stroke()
  ctx.restore()
}

function drawEmptyIcon(
  ctx: CanvasRenderingContext2D,
  cx: number,
  cy: number,
): void {
  const size = 14
  ctx.save()
  ctx.fillStyle = COLORS.surface2
  roundRect(ctx, cx - size / 2, cy - size / 2, size, size, 4)
  ctx.fill()
  ctx.restore()
}

/** 用 Canvas 2D 直接绘制月度矩阵 PNG，无需外部截图依赖 */
export async function exportMatrixPng(data: MatrixExportData): Promise<void> {
  const padding = 24
  const nameCol = 76
  const dayCol = 30
  const titleH = 38
  const headH = 30
  const rowH = 34
  const footerH = 30
  const width = padding * 2 + nameCol + dayCol * data.dayKeys.length
  const height =
    padding * 2 + titleH + headH + rowH * data.rows.length + footerH
  const scale = 2

  const canvas = document.createElement('canvas')
  canvas.width = width * scale
  canvas.height = height * scale
  const ctx = canvas.getContext('2d')
  if (!ctx) return
  ctx.scale(scale, scale)

  ctx.fillStyle = COLORS.surface
  roundRect(ctx, 0, 0, width, height, 14)
  ctx.fill()

  ctx.fillStyle = COLORS.text
  ctx.font = `600 15px ${FONT}`
  ctx.textBaseline = 'middle'
  ctx.textAlign = 'left'
  ctx.fillText(data.title, padding, padding + titleH / 2)

  const headY = padding + titleH
  ctx.font = `500 11px ${FONT}`
  ctx.fillStyle = COLORS.muted
  ctx.fillText('习惯', padding, headY + headH / 2)
  data.dayKeys.forEach((date, index) => {
    const cx = padding + nameCol + dayCol * (index + 0.5)
    const isToday = date === data.today
    ctx.fillStyle = isToday ? COLORS.accent : COLORS.muted
    ctx.font = `${isToday ? '700' : '500'} 11px ${FONT}`
    ctx.textAlign = 'center'
    ctx.fillText(String(Number(date.slice(-2))), cx, headY + headH / 2)
  })

  ctx.strokeStyle = COLORS.border
  ctx.lineWidth = 1
  ctx.beginPath()
  ctx.moveTo(padding, headY + headH)
  ctx.lineTo(width - padding, headY + headH)
  ctx.stroke()

  data.rows.forEach((row, rowIndex) => {
    const rowY = headY + headH + rowIndex * rowH
    const centerY = rowY + rowH / 2
    ctx.textAlign = 'left'
    ctx.font = `500 12px ${FONT}`
    ctx.fillStyle = COLORS.text
    ctx.fillText(row.name, padding, centerY)

    row.done.forEach((done, dayIndex) => {
      const cx = padding + nameCol + dayCol * (dayIndex + 0.5)
      if (done) drawCheckIcon(ctx, cx, centerY, 8)
      else drawEmptyIcon(ctx, cx, centerY)
    })

    if (rowIndex < data.rows.length - 1) {
      ctx.strokeStyle = COLORS.border
      ctx.beginPath()
      ctx.moveTo(padding, rowY + rowH)
      ctx.lineTo(width - padding, rowY + rowH)
      ctx.stroke()
    }
  })

  const footerY = height - padding - footerH / 2
  drawCheckIcon(ctx, padding + 9, footerY, 7)
  ctx.textAlign = 'left'
  ctx.font = `400 11px ${FONT}`
  ctx.fillStyle = COLORS.muted
  ctx.fillText('已打卡', padding + 22, footerY)
  drawEmptyIcon(ctx, padding + 80, footerY)
  ctx.fillText('未打卡', padding + 93, footerY)
  ctx.textAlign = 'right'
  ctx.fillText(`共 ${data.rows.length} 项习惯`, width - padding, footerY)

  await new Promise<void>((resolve) => {
    canvas.toBlob((blob) => {
      if (!blob) {
        resolve()
        return
      }
      const url = URL.createObjectURL(blob)
      const link = document.createElement('a')
      link.href = url
      link.download = data.fileName
      document.body.appendChild(link)
      link.click()
      link.remove()
      // 立即 revoke 会让部分浏览器取消尚未开始的下载，延迟释放
      window.setTimeout(() => URL.revokeObjectURL(url), 60_000)
      resolve()
    }, 'image/png')
  })
}
