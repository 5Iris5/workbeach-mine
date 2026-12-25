export const AVATAR_SIZE = 160
export const DISPLAY_NAME_MAX = 40

export function normalizeDisplayName(value: string): string | null {
  const trimmed = value.trim()
  if (!trimmed) return null
  return trimmed.slice(0, DISPLAY_NAME_MAX)
}

export function isAvatarImage(file: File): boolean {
  return file.type === 'image/jpeg' || file.type === 'image/png' || file.type === 'image/webp'
}

/** 居中裁剪为正方形并压缩，避免大图直接以 base64 落库 */
export function compressAvatar(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    if (!isAvatarImage(file)) {
      reject(new Error('仅支持 JPG、PNG 或 WebP 图片'))
      return
    }
    const reader = new FileReader()
    reader.onerror = () => reject(new Error('读取图片失败'))
    reader.onload = () => {
      const image = new Image()
      image.onerror = () => reject(new Error('图片解析失败'))
      image.onload = () => {
        const side = Math.min(image.width, image.height)
        const sx = (image.width - side) / 2
        const sy = (image.height - side) / 2
        const canvas = document.createElement('canvas')
        canvas.width = AVATAR_SIZE
        canvas.height = AVATAR_SIZE
        const ctx = canvas.getContext('2d')
        if (!ctx) {
          reject(new Error('浏览器不支持图片压缩'))
          return
        }
        ctx.fillStyle = '#fff'
        ctx.fillRect(0, 0, AVATAR_SIZE, AVATAR_SIZE)
        ctx.drawImage(image, sx, sy, side, side, 0, 0, AVATAR_SIZE, AVATAR_SIZE)
        resolve(canvas.toDataURL('image/jpeg', 0.85))
      }
      image.src = String(reader.result)
    }
    reader.readAsDataURL(file)
  })
}
