import { useEffect, useState, type ReactNode } from 'react'
import { QueryClientProvider } from '@tanstack/react-query'
import { queryClient } from '../lib/query-client'
import { shouldUseMock } from '../lib/backend-routing'
import { TimerProvider } from '../features/focus/timer/TimerProvider'

interface ProvidersProps {
  children: ReactNode
}

export function Providers({ children }: ProvidersProps) {
  const [ready, setReady] = useState(!import.meta.env.DEV || !shouldUseMock())

  useEffect(() => {
    if (!import.meta.env.DEV || !shouldUseMock()) return

    import('../mocks/browser')
      .then(({ worker }) =>
        worker.start({ onUnhandledRequest: 'bypass' }),
      )
      .catch(() => undefined)
      .finally(() => setReady(true))
  }, [])

  if (!ready) return null

  return (
    <QueryClientProvider client={queryClient}>
      <TimerProvider>{children}</TimerProvider>
    </QueryClientProvider>
  )
}
