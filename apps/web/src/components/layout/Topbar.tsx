import { Menu } from 'lucide-react'
import { useLocation } from 'react-router-dom'
import { navGroups, settingsItem } from '../../navigation'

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
  const userName = import.meta.env.VITE_CURRENT_USER_NAME || '未登录'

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
      <div className="user-chip" title="当前登录用户">
        <span className="user-avatar">{userName.slice(0, 1)}</span>
        <span className="user-name">{userName}</span>
      </div>
    </header>
  )
}
