import { setupWorker } from 'msw/browser'
import { isRealBackendPath } from '../lib/backend-routing'
import { handlers } from './handlers'

const mockHandlers = handlers.filter((handler) => {
  const path =
    'path' in handler.info && typeof handler.info.path === 'string'
      ? handler.info.path
      : ''
  return !isRealBackendPath(path)
})

export const worker = setupWorker(...mockHandlers)
