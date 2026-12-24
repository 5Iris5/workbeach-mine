import { useEffect, useRef } from 'react'
import { Chart } from '@antv/g2'
import type { G2Spec } from '@antv/g2'

interface AntVChartProps {
  spec: G2Spec
  height?: number
  className?: string
  onDatumClick?: (datum: Record<string, unknown>) => void
}

/** AntV G2 5.x 的 React 挂载封装：规格变化时重建，点击图元回传原始数据行 */
export function AntVChart({ spec, height = 220, className, onDatumClick }: AntVChartProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  const clickRef = useRef(onDatumClick)
  clickRef.current = onDatumClick
  const specRef = useRef(spec)
  specRef.current = spec
  // 仅用于检测规格变化；不能直接 JSON 反序列化 spec，否则 formatter 等函数会丢失
  const specKey = JSON.stringify(spec, (_key, value) => (typeof value === 'function' ? null : value))

  useEffect(() => {
    const container = containerRef.current
    if (!container) return
    const chart = new Chart({ container, autoFit: true, height })
    chart.options(specRef.current)
    chart.on(
      'element:click',
      (event: { data?: { data?: Record<string, unknown> } }) => {
        const datum = event?.data?.data
        if (datum) clickRef.current?.(datum)
      },
    )
    void chart.render()
    return () => chart.destroy()
  }, [specKey, height])

  return <div ref={containerRef} className={className} style={{ height }} />
}
