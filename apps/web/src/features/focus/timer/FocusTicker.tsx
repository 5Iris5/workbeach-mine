import { useTimer } from './timer-context'

function formatRemaining(ms: number): string {
  const total = Math.ceil(ms / 1000)
  const minutes = Math.floor(total / 60)
  const seconds = total % 60
  return `${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`
}

/** AppShell 常驻状态：切页面/看历史日期时仍能看到进行中的番茄 */
export function FocusTicker() {
  const { state, remainingMs } = useTimer()
  if (state.status === 'idle') return null

  return (
    <div className="focus-ticker" role="status" aria-live="off">
      <span className="focus-ticker-dot" />
      <span>
        {state.status === 'paused' ? '已暂停' : '专注中'} · {formatRemaining(remainingMs)}
      </span>
    </div>
  )
}
