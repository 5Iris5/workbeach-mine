import { NavLink } from 'react-router-dom'
import { navGroups, settingsItem } from '../../navigation'
import { NavIcon } from './NavIcon'

interface SidebarProps {
  open: boolean
  onClose: () => void
}

export function Sidebar({ open, onClose }: SidebarProps) {
  return (
    <aside className={`sidebar${open ? ' open' : ''}`}>
      <div className="brand">
        <div className="brand-mark">M</div>
        <div>
          <div className="brand-name">MY SPACE</div>
          <div className="brand-sub">WORK · STUDY · LIFE</div>
        </div>
      </div>

      <nav className="nav-groups" onClick={onClose}>
        {navGroups.map((group) => (
          <div className="nav-group" key={group.index}>
            <div className="nav-group-title">
              <span className="nav-group-index">{group.index}</span>
              <span>{group.label}</span>
            </div>
            {group.items.map((item) => (
              <NavLink
                key={item.path}
                to={item.path}
                className={({ isActive }) =>
                  `nav-link${isActive ? ' active' : ''}`
                }
              >
                <NavIcon name={item.icon} />
                {item.label}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>

      <div className="sidebar-footer">
        <NavLink
          to={settingsItem.path}
          className={({ isActive }) => `nav-link${isActive ? ' active' : ''}`}
        >
          <NavIcon name={settingsItem.icon} />
          {settingsItem.label}
        </NavLink>
      </div>
    </aside>
  )
}
