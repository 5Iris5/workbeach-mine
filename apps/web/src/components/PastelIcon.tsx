import alarmClock from '../assets/icons/pastel/withicons-pastel--alarm-clock.svg?url'
import edit from '../assets/icons/pastel/withicons-pastel--edit.svg?url'
import flower from '../assets/icons/pastel/withicons-pastel--flower-2.svg?url'
import hourglass from '../assets/icons/pastel/withicons-pastel--hourglass.svg?url'
import frown from '../assets/icons/pastel/withicons-pastel--frown.svg?url'
import heartPulse from '../assets/icons/pastel/withicons-pastel--heart-pulse.svg?url'
import laugh from '../assets/icons/pastel/withicons-pastel--laugh.svg?url'
import meh from '../assets/icons/pastel/withicons-pastel--meh.svg?url'
import smilePlus from '../assets/icons/pastel/withicons-pastel--smile-plus.svg?url'
import worried from '../assets/icons/pastel/withicons-pastel--worried.svg?url'

export const PASTEL_ICON_NAMES = [
  'alarm-clock',
  'edit',
  'flower',
  'frown',
  'heart-pulse',
  'hourglass',
  'laugh',
  'meh',
  'smile-plus',
  'worried',
] as const

export type PastelIconName = (typeof PASTEL_ICON_NAMES)[number]

const SOURCES: Record<PastelIconName, string> = {
  'alarm-clock': alarmClock,
  edit,
  flower,
  frown,
  'heart-pulse': heartPulse,
  hourglass,
  laugh,
  meh,
  'smile-plus': smilePlus,
  worried,
}

export interface PastelIconProps {
  name: PastelIconName
  size?: number
  className?: string
  title?: string
}

/**
 * Pastel 多色 SVG 图标。
 * SVG 自带 fill 配色，因此用 img 呈现，不跟随 currentColor 染色。
 */
export function PastelIcon({
  name,
  size = 24,
  className,
  title,
}: PastelIconProps) {
  return (
    <img
      src={SOURCES[name]}
      width={size}
      height={size}
      className={className}
      alt={title ?? ''}
      aria-hidden={title ? undefined : true}
      draggable={false}
    />
  )
}
