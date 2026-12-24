import { useEffect, useRef, useState } from 'react'
import type { ReviewPeriod, ReviewRange } from '@workbeach/shared'
import { ChevronDown, ChevronLeft, ChevronRight } from 'lucide-react'
import {
  buildMonthOptions,
  buildWeekOptions,
  buildYearOptions,
  formatPeriodLabel,
} from '../logic'

interface ReviewPeriodPickerProps {
  period: Exclude<ReviewPeriod, 'custom'>
  range: ReviewRange
  today: string
  onSelect: (anchor: string) => void
}

/** 区间标签 + 周期下拉：候选项按维度粒度不同，但一律以区间/周期表述，不出现单日 */
export function ReviewPeriodPicker({ period, range, today, onSelect }: ReviewPeriodPickerProps) {
  const [open, setOpen] = useState(false)
  const [monthYear, setMonthYear] = useState(Number(range.from.slice(0, 4)))
  const rootRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    if (!open) return
    setMonthYear(Number(range.from.slice(0, 4)))
    function onPointerDown(event: MouseEvent) {
      if (rootRef.current && !rootRef.current.contains(event.target as Node)) setOpen(false)
    }
    function onKeyDown(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }
    document.addEventListener('mousedown', onPointerDown)
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('mousedown', onPointerDown)
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open, range.from])

  function choose(anchor: string) {
    setOpen(false)
    onSelect(anchor)
  }

  const options =
    period === 'week'
      ? buildWeekOptions(today)
      : period === 'year'
        ? buildYearOptions(today)
        : buildMonthOptions(monthYear)

  return (
    <div className="review-period-picker" ref={rootRef}>
      <button
        type="button"
        className={`review-range-trigger${open ? ' is-open' : ''}`}
        aria-label="选择统计周期"
        aria-expanded={open}
        onClick={() => setOpen((value) => !value)}
      >
        {formatPeriodLabel(period, range, today)}
        <ChevronDown size={14} strokeWidth={1.8} />
      </button>
      {open && (
        <div className="review-period-popover" role="dialog" aria-label="统计周期列表">
          {period === 'month' ? (
            <>
              <div className="review-popover-head">
                <button
                  type="button"
                  className="review-popover-arrow"
                  aria-label="上一年"
                  onClick={() => setMonthYear((year) => year - 1)}
                >
                  <ChevronLeft size={14} strokeWidth={1.8} />
                </button>
                <span>{monthYear} 年</span>
                <button
                  type="button"
                  className="review-popover-arrow"
                  aria-label="下一年"
                  onClick={() => setMonthYear((year) => year + 1)}
                >
                  <ChevronRight size={14} strokeWidth={1.8} />
                </button>
              </div>
              <div className="review-month-grid">
                {options.map((option) => (
                  <button
                    type="button"
                    key={option.key}
                    className={`review-month-cell${option.key === range.from ? ' is-active' : ''}`}
                    onClick={() => choose(option.key)}
                  >
                    {option.label}
                  </button>
                ))}
              </div>
            </>
          ) : (
            <>
              <div className="review-popover-head is-plain">
                <span>{period === 'week' ? '最近 6 周' : '近 10 年'}</span>
                <span>{period === 'week' ? '每周 7 天' : '全年 01/01 – 12/31'}</span>
              </div>
              <div className="review-period-options">
                {options.map((option) => (
                  <button
                    type="button"
                    key={option.key}
                    className={`review-period-option${option.key === range.from ? ' is-active' : ''}`}
                    onClick={() => choose(option.key)}
                  >
                    <span>{option.label}</span>
                    {option.hint && <span className="review-option-hint">{option.hint}</span>}
                  </button>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </div>
  )
}
