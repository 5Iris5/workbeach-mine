import { useEffect, type ReactNode } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { ApiError } from '../../lib/api-client'
import { queryClient } from '../../lib/query-client'
import { fetchMe } from './api'
import { LoginPage } from './LoginPage'
import './auth.css'

interface AuthGateProps {
  children: ReactNode
}

export function AuthGate({ children }: AuthGateProps) {
  const client = useQueryClient()
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: Infinity,
  })

  useEffect(() => {
    const onUnauthorized = () => {
      void client.invalidateQueries({ queryKey: ['auth', 'me'] })
    }
    window.addEventListener('oneday:unauthorized', onUnauthorized)
    return () => window.removeEventListener('oneday:unauthorized', onUnauthorized)
  }, [client])

  if (me.isPending) {
    return <div className="auth-gate-loading">正在加载 ONE DAY…</div>
  }

  if (me.isError) {
    if (me.error instanceof ApiError && me.error.status === 401) {
      return (
        <LoginPage
          onSuccess={() => {
            void queryClient.invalidateQueries({ queryKey: ['auth', 'me'] })
          }}
        />
      )
    }
    return (
      <div className="auth-gate-error">
        <span>无法连接服务，请稍后重试</span>
        <button type="button" onClick={() => void me.refetch()}>
          重试
        </button>
      </div>
    )
  }

  return <>{children}</>
}
