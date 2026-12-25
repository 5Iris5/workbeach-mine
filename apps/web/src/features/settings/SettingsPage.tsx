import { useEffect, useRef, useState, type ChangeEvent } from 'react'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { Check, LogOut, Upload, X } from 'lucide-react'
import { fetchMe, logout, patchMe } from '../auth/api'
import { compressAvatar, DISPLAY_NAME_MAX, normalizeDisplayName } from './logic'
import './settings.css'

export function SettingsPage() {
  const queryClient = useQueryClient()
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: Infinity,
  })
  const fileRef = useRef<HTMLInputElement>(null)
  const [displayName, setDisplayName] = useState('')
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!me.data) return
    setDisplayName(me.data.displayName ?? '')
    setAvatarUrl(me.data.avatarUrl)
  }, [me.data])

  const label = me.data?.displayName || me.data?.username || '未登录'

  async function handleAvatarChange(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError(null)
    setNotice(null)
    try {
      setAvatarUrl(await compressAvatar(file))
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '头像处理失败')
    }
  }

  async function handleSave() {
    setSaving(true)
    setError(null)
    setNotice(null)
    try {
      const updated = await patchMe({
        displayName: normalizeDisplayName(displayName),
        avatarUrl,
      })
      queryClient.setQueryData(['auth', 'me'], updated)
      setNotice('已保存')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败')
    } finally {
      setSaving(false)
    }
  }

  async function handleLogout() {
    await logout()
    queryClient.clear()
    window.location.assign('/today')
  }

  return (
    <div className="settings-page">
      <header className="settings-header">
        <p className="settings-eyebrow">SETTINGS</p>
        <h1 className="settings-title">个人设置</h1>
        <p className="settings-subtitle">管理显示名、头像与登录状态</p>
      </header>

      <section className="settings-card">
        <div className="settings-card-head">
          <h2 className="settings-card-title">个人资料</h2>
          <span className="settings-account">登录账号：{me.data?.username ?? '—'}</span>
        </div>

        <div className="settings-row">
          <span className="settings-label">用户图像</span>
          <div className="settings-avatar-edit">
            <button
              type="button"
              className="settings-avatar-btn"
              onClick={() => fileRef.current?.click()}
              title="点击更换头像"
            >
              {avatarUrl ? (
                <img src={avatarUrl} alt="头像预览" />
              ) : (
                <span>{label.slice(0, 1)}</span>
              )}
            </button>
            <input
              ref={fileRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              className="settings-file-input"
              onChange={(event) => void handleAvatarChange(event)}
            />
            <button
              type="button"
              className="settings-avatar-action"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={13} strokeWidth={1.9} /> 更换图片
            </button>
            {avatarUrl && (
              <button
                type="button"
                className="settings-avatar-clear"
                title="恢复默认头像"
                aria-label="恢复默认头像"
                onClick={() => setAvatarUrl(null)}
              >
                <X size={13} strokeWidth={2} />
              </button>
            )}
          </div>
        </div>

        <div className="settings-row">
          <label className="settings-label" htmlFor="settings-display-name">
            显示名
          </label>
          <input
            id="settings-display-name"
            className="settings-input"
            type="text"
            maxLength={DISPLAY_NAME_MAX}
            value={displayName}
            placeholder={me.data?.username ?? '输入显示名'}
            onChange={(event) => {
              setError(null)
              setNotice(null)
              setDisplayName(event.target.value)
            }}
          />
        </div>

        <div className="settings-actions">
          <button
            type="button"
            className="settings-save"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <Check size={14} strokeWidth={2.3} /> {saving ? '保存中…' : '保存'}
          </button>
          {me.data?.authMode === 'cookie' && (
            <button
              type="button"
              className="settings-logout"
              onClick={() => void handleLogout()}
            >
              <LogOut size={14} strokeWidth={1.9} /> 退出登录
            </button>
          )}
          {notice && <span className="settings-notice">{notice}</span>}
          {error && <span className="settings-error">{error}</span>}
        </div>
      </section>
    </div>
  )
}
