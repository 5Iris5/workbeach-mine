import { API_PREFIX } from '@workbeach/shared'

const baseUrl = import.meta.env.VITE_API_BASE_URL ?? API_PREFIX

export async function apiFetch<T>(
  path: string,
  init?: RequestInit,
): Promise<T> {
  const relativePath = path.startsWith(API_PREFIX)
    ? path.slice(API_PREFIX.length)
    : path
  const response = await fetch(`${baseUrl}${relativePath}`, {
    ...init,
    credentials: 'include',
    headers: {
      'Content-Type': 'application/json',
      ...init?.headers,
    },
  })

  if (!response.ok) {
    let message = `请求失败：${response.status}`
    try {
      const body = (await response.json()) as { message?: string }
      if (body.message) message = body.message
    } catch {
      // 响应体不是 JSON 时保留状态码提示
    }
    throw new Error(message)
  }

  if (response.status === 204) {
    return undefined as T
  }

  return (await response.json()) as T
}
