import type { LucideIcon } from 'lucide-react'
import {
  BookOpen,
  CalendarCheck2,
  CalendarDays,
  ChartNoAxesColumn,
  Database,
  Heart,
  House,
  Layers3,
  Lightbulb,
  MessageCircle,
  SlidersHorizontal,
  Zap,
} from 'lucide-react'
import type { NavIconName } from '../../navigation'

/** 菜单图标 id → lucide 组件；颜色继承 currentColor，由 .nav-link 状态控制 */
const ICONS: Record<NavIconName, LucideIcon> = {
  today: CalendarCheck2,
  chat: MessageCircle,
  study: BookOpen,
  calendar: CalendarDays,
  health: Heart,
  life: House,
  inspiration: Lightbulb,
  automation: Zap,
  knowledge: Layers3,
  memory: Database,
  review: ChartNoAxesColumn,
  settings: SlidersHorizontal,
}

export function NavIcon({ name }: { name: NavIconName }) {
  const Icon = ICONS[name]
  return <Icon className="nav-icon" size={16} strokeWidth={1.8} aria-hidden="true" />
}
