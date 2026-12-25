import { useState, type FormEvent } from 'react'
import { Lock, User } from 'lucide-react'
import { login } from './api'
import './auth.css'

interface LoginPageProps {
  onSuccess: () => void
}

export function LoginPage({ onSuccess }: LoginPageProps) {
  const [username, setUsername] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [submitting, setSubmitting] = useState(false)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    if (!username.trim() || !password) {
      setError('请输入账号和密码')
      return
    }
    setSubmitting(true)
    setError(null)
    try {
      await login({ username: username.trim(), password })
      onSuccess()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '登录失败，请重试')
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <div className="auth-page">
      <div className="auth-card" role="main">
        <div className="auth-brand">
          <span className="auth-brand-mark">D</span>
          <span className="auth-brand-name">ONE DAY</span>
        </div>
        <h1 className="auth-title">登录工作台</h1>
        <p className="auth-subtitle">使用预置账号进入你的个人空间</p>

        <form className="auth-form" onSubmit={(event) => void handleSubmit(event)}>
          <label className="auth-field">
            <span className="auth-field-label">账号</span>
            <span className="auth-input-wrap">
              <User size={15} strokeWidth={1.8} aria-hidden="true" />
              <input
                autoFocus
                autoComplete="username"
                type="text"
                value={username}
                onChange={(event) => {
                  setError(null)
                  setUsername(event.target.value)
                }}
                placeholder="请输入账号"
              />
            </span>
          </label>
          <label className="auth-field">
            <span className="auth-field-label">密码</span>
            <span className="auth-input-wrap">
              <Lock size={15} strokeWidth={1.8} aria-hidden="true" />
              <input
                autoComplete="current-password"
                type="password"
                value={password}
                onChange={(event) => {
                  setError(null)
                  setPassword(event.target.value)
                }}
                placeholder="请输入密码"
              />
            </span>
          </label>

          {error && <p className="auth-error" role="alert">{error}</p>}

          <button
            type="submit"
            className="auth-submit"
            disabled={submitting}
          >
            {submitting ? '登录中…' : '登录'}
          </button>
        </form>
        <p className="auth-foot">账号由管理员预置，不开放自助注册</p>
      </div>
    </div>
  )
}
