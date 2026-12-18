import {
  Droplets,
  Dumbbell,
  Moon,
  Scale,
  Sparkles,
  Sunrise,
  UtensilsCrossed,
  Waves,
  type LucideIcon,
} from 'lucide-react'

const ICONS: Record<string, LucideIcon> = {
  sleep: Moon,
  wake: Sunrise,
  water: Droplets,
  skincare: Sparkles,
  footbath: Waves,
  weigh: Scale,
  exercise: Dumbbell,
  cooking: UtensilsCrossed,
}

export function HealthIcon({ name, size = 20 }: { name: string; size?: number }) {
  const Icon = ICONS[name] ?? Sparkles
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />
}
