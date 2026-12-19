import { useEffect, useMemo, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, PenLine } from 'lucide-react'
import type { GoalDocSavePayload } from './components/GoalDocEditor'
import { GoalDocEditor } from './components/GoalDocEditor'
import { GoalDocTile } from './components/GoalDocTile'
import {
  useAnnualGoals,
  useCreateAnnualGoal,
  useDeleteAnnualGoal,
  useUpdateAnnualGoal,
} from './hooks'
import './calendar.css'

/** 与原 CSS 断点一致的瀑布流列数 */
function columnCountFor(width: number): number {
  if (width <= 720) return 1
  if (width <= 1280) return 2
  return 3
}

/** 列数随窗口宽度变化，用于把卡片按「从左到右」轮流分到各列 */
function useMasonryColumnCount(): number {
  const [count, setCount] = useState(() =>
    columnCountFor(typeof window === 'undefined' ? 1440 : window.innerWidth),
  )
  useEffect(() => {
    const onResize = () => setCount(columnCountFor(window.innerWidth))
    window.addEventListener('resize', onResize)
    return () => window.removeEventListener('resize', onResize)
  }, [])
  return count
}

/** 统一的年度清单页面：行优先瀑布流卡片，按年份增删改与回看 */
export function AnnualGoalsPage() {
  const goalsQuery = useAnnualGoals()
  const createDoc = useCreateAnnualGoal()
  const updateDoc = useUpdateAnnualGoal()
  const deleteDoc = useDeleteAnnualGoal()
  const [creating, setCreating] = useState(false)
  const [error, setError] = useState('')
  const columnCount = useMasonryColumnCount()

  const currentYear = new Date().getFullYear()
  const docs = useMemo(
    () =>
      (goalsQuery.data ?? [])
        .filter((doc) => doc.blocks.length > 0)
        .sort((a, b) => b.year - a.year),
    [goalsQuery.data],
  )
  /** 新增时可选年份：今年起往后 5 年，排除已有清单的年份；历史年份只读，不提供补录入口 */
  const yearOptions = useMemo(() => {
    const taken = new Set((goalsQuery.data ?? []).map((doc) => doc.year))
    const options: number[] = []
    for (let year = currentYear; year <= currentYear + 5; year += 1) {
      if (!taken.has(year)) options.push(year)
    }
    return options
  }, [goalsQuery.data, currentYear])

  async function handleCreate(payload: GoalDocSavePayload) {
    setError('')
    await createDoc.mutateAsync({
      year: payload.year ?? yearOptions[0] ?? currentYear,
      blocks: payload.blocks,
    })
  }

  /** 今年之前的清单只读，页面层也拦一道，避免绕过 UI */
  function isHistory(id: string): boolean {
    const doc = docs.find((item) => item.id === id)
    return Boolean(doc && doc.year < currentYear)
  }

  async function handleSave(id: string, payload: GoalDocSavePayload) {
    setError('')
    if (isHistory(id)) return
    await updateDoc.mutateAsync({ id, input: { blocks: payload.blocks } })
  }

  async function handleDelete(id: string) {
    setError('')
    if (isHistory(id)) return
    try {
      await deleteDoc.mutateAsync(id)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '删除失败，请重试')
    }
  }

  /** 轮流分列：卡片按「第一行从左到右、第二行接着从左到右」排布，列内自然错落 */
  const items: ReactNode[] = []
  if (creating) {
    items.push(
      <GoalDocEditor
        key="__create"
        mode="create"
        blocks={[]}
        year={yearOptions[0]}
        yearOptions={yearOptions}
        onCancel={() => setCreating(false)}
        onSave={handleCreate}
      />,
    )
  }
  for (const doc of docs) {
    items.push(
      <GoalDocTile
        key={doc.id}
        doc={doc}
        readOnly={doc.year < currentYear}
        onSave={(payload) => handleSave(doc.id, payload)}
        onDelete={() => handleDelete(doc.id)}
      />,
    )
  }
  const columns: ReactNode[][] = Array.from({ length: columnCount }, () => [])
  items.forEach((item, index) => columns[index % columnCount].push(item))

  return (
    <div className="cal-page">
      <header className="cal-header">
        <div>
          <p className="cal-eyebrow">ANNUAL GOALS</p>
          <h1 className="cal-title">年度清单</h1>
          <p className="cal-subtitle">按年份回看与维护每一年写下的目标</p>
        </div>
        <div className="cal-header-actions">
          <Link className="cal-today-btn" to="/calendar">
            <ArrowLeft size={14} strokeWidth={1.9} /> 返回日历
          </Link>
          <button
            type="button"
            className="cal-create-btn"
            disabled={creating || yearOptions.length === 0}
            onClick={() => {
              setError('')
              setCreating(true)
            }}
          >
            <PenLine size={14} strokeWidth={1.9} /> 新增年度清单
          </button>
        </div>
      </header>

      {error && <p className="cal-page-error">{error}</p>}

      {goalsQuery.isLoading ? (
        <p className="cal-muted-line">加载中…</p>
      ) : !creating && docs.length === 0 ? (
        <section className="cal-panel cal-archive-empty">
          <p>还没有年度清单记录。</p>
          <button
            type="button"
            className="cal-text-action"
            disabled={yearOptions.length === 0}
            onClick={() => setCreating(true)}
          >
            新增一份年度清单
          </button>
        </section>
      ) : (
        <div className="cal-goal-masonry">
          {columns.map((column, index) => (
            <div className="cal-goal-masonry-col" key={index}>
              {column}
            </div>
          ))}
        </div>
      )}
    </div>
  )
}
