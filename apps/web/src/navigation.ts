export type NavIconName =
  | 'today'
  | 'chat'
  | 'study'
  | 'calendar'
  | 'health'
  | 'life'
  | 'inspiration'
  | 'automation'
  | 'knowledge'
  | 'memory'
  | 'review'
  | 'settings'

export interface NavItem {
  label: string
  path: string
  icon: NavIconName
}

export interface NavGroup {
  index: string
  label: string
  items: NavItem[]
}

export const navGroups: NavGroup[] = [
  {
    index: '01',
    label: 'Today',
    items: [
      { label: '今日', path: '/today', icon: 'today' },
      { label: '聊天', path: '/chat', icon: 'chat' },
    ],
  },
  {
    index: '02',
    label: 'Calendar',
    items: [
      { label: '专注', path: '/learning', icon: 'study' },
      { label: '日历', path: '/calendar', icon: 'calendar' },
    ],
  },
  {
    index: '03',
    label: 'Life',
    items: [
      { label: '健康', path: '/health', icon: 'health' },
      { label: '生活', path: '/life', icon: 'life' },
      { label: '灵感', path: '/inspiration', icon: 'inspiration' },
    ],
  },
  {
    index: '04',
    label: 'AUTOMATIC',
    items: [
      { label: '自动化', path: '/automation', icon: 'automation' },
      { label: '知识库', path: '/knowledge', icon: 'knowledge' },
    ],
  },
  {
    index: '05',
    label: 'Efficiency',
    items: [
      { label: '记忆', path: '/memory', icon: 'memory' },
      { label: '统计复盘', path: '/review', icon: 'review' },
    ],
  },
]

export const settingsItem: NavItem = {
  label: '个人设置',
  path: '/settings',
  icon: 'settings',
}
