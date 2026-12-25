import { LogOut, Menu } from 'lucide-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useLocation } from 'react-router-dom'
import { navGroups, settingsItem } from '../../navigation'
import { fetchMe, logout } from '../../features/auth/api'
import { queryClient } from '../../lib/query-client'

interface TopbarProps {
  onOpenMenu: () => void
}

export function Topbar({ onOpenMenu }: TopbarProps) {
  const location = useLocation()
  const allItems = [...navGroups.flatMap((group) => group.items), settingsItem]
  const current = allItems.find(
    (item) =>
      location.pathname === item.path ||
      (item.path !== '/' && location.pathname.startsWith(`${item.path}/`)),
  )
  const me = useQuery({
    queryKey: ['auth', 'me'],
    queryFn: fetchMe,
    retry: false,
    staleTime: Infinity,
  })
  const userName =
    me.data?.displayName ||
    me.data?.username ||
    import.meta.env.VITE_CURRENT_USER_NAME ||
    '未登录'

  async function handleLogout() {
    await logout()
    queryClient.clear()
    window.location.assign('/today')
  }

  return (
    <header className="topbar">
      <button
        type="button"
        className="menu-btn"
        aria-label="打开菜单"
        onClick={onOpenMenu}
      >
        <Menu size={18} strokeWidth={1.8} />
      </button>
      <div className="breadcrumb">
        ONE DAY / {current?.label ?? '工作台'}
      </div>
      <div className="topbar-spacer" />
      <input
        className="search-box"
        type="search"
        placeholder="搜索工作台"
        aria-label="搜索工作台"
      />
      <Link to="/settings" className="user-chip" title="个人设置">
        {me.data?.avatarUrl ? (
          <img
            className="user-avatar user-avatar-img"
            src={me.data.avatarUrl}
            alt=""
          />
        ) : (
          <span className="user-avatar">{userName.slice(0, 1)}</span>
        )}
        <span className="user-name">{userName}</span>
      </Link>
      {me.data?.authMode === 'cookie' && (
        <button
          type="button"
          className="topbar-logout"
          title="退出登录"
          aria-label="退出登录"
          onClick={() => void handleLogout()}
        >
          <LogOut size={15} strokeWidth={1.8} />
        </button>
      )}
    </header>
  )
}
