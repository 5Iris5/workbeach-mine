import { useEffect, useRef, useState, type KeyboardEvent } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { ArrowLeft, ImagePlus, Trash2, X } from 'lucide-react'
import { RichTextEditor } from './components/RichTextEditor'
import { useCreateLifeCard, useLifeCard, useUpdateLifeCard } from './hooks'
import { compressImage, todayIsoDate } from './logic'
import './life.css'

export function LifeEditorPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const coverRef = useRef<HTMLInputElement>(null)

  const existing = useLifeCard(id)
  const createCard = useCreateLifeCard()
  const updateCard = useUpdateLifeCard()

  const [title, setTitle] = useState('')
  const [date, setDate] = useState(todayIsoDate())
  const [imageUrl, setImageUrl] = useState<string | undefined>(undefined)
  const [tags, setTags] = useState<string[]>([])
  const [tagDraft, setTagDraft] = useState('')
  const [content, setContent] = useState('')
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  // 编辑模式首次数据到达后填充表单（每篇文章只同步一次，不覆盖后续输入）
  const [loadedId, setLoadedId] = useState<string | null>(null)
  useEffect(() => {
    if (!id || !existing.data || loadedId === id) return
    setLoadedId(id)
    setTitle(existing.data.title)
    setDate(existing.data.date)
    setImageUrl(existing.data.imageUrl)
    setTags(existing.data.tags)
    setContent(existing.data.content)
  }, [id, existing.data, loadedId])

  function addTag() {
    const value = tagDraft.trim().replace(/[,，]/g, '')
    if (value && !tags.includes(value)) setTags([...tags, value])
    setTagDraft('')
  }

  function handleTagKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',' || event.key === '，') {
      event.preventDefault()
      addTag()
    }
  }

  async function handleCoverFile(file: File | undefined) {
    if (!file) return
    setError('')
    try {
      setImageUrl(await compressImage(file))
    } catch {
      setError('封面图片处理失败，请换一张试试')
    } finally {
      if (coverRef.current) coverRef.current.value = ''
    }
  }

  async function handleSave() {
    const finalTitle = title.trim()
    if (!finalTitle) {
      setError('请先填一个标题')
      return
    }
    setError('')
    setSaving(true)
    try {
      const input = {
        title: finalTitle,
        date,
        imageUrl: imageUrl ?? null,
        tags,
        content,
      }
      const saved = id
        ? await updateCard.mutateAsync({ id, input })
        : await createCard.mutateAsync(input)
      navigate(`/life/${saved.id}`)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : '保存失败，请重试')
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="life-page life-editor-page">
      <header className="life-editor-bar">
        <div className="life-editor-bar-left">
          <Link className="life-back-btn" to="/life" aria-label="返回生活页">
            <ArrowLeft size={16} strokeWidth={1.9} />
          </Link>
          <span className="life-editor-bar-title">{id ? '编辑文章' : '新建文章'}</span>
        </div>
        <div className="life-editor-bar-actions">
          <Link className="text-btn" to="/life">
            取消
          </Link>
          <button
            type="button"
            className="life-save-btn"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            {saving ? '保存中…' : '保存'}
          </button>
        </div>
      </header>

      {error && <p className="life-error life-editor-error">{error}</p>}

      <div className="life-editor-sheet">
        {imageUrl ? (
          <div className="life-editor-cover">
            <img src={imageUrl} alt="文章封面" />
            <div className="life-editor-cover-actions">
              <button
                type="button"
                className="life-cover-action"
                onClick={() => coverRef.current?.click()}
              >
                <ImagePlus size={14} /> 更换封面
              </button>
              <button
                type="button"
                className="life-cover-action"
                onClick={() => setImageUrl(undefined)}
              >
                <Trash2 size={14} /> 移除
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="life-cover-add"
            onClick={() => coverRef.current?.click()}
          >
            <ImagePlus size={16} strokeWidth={1.8} /> 添加封面图片
          </button>
        )}
        <input
          ref={coverRef}
          type="file"
          accept="image/*"
          className="life-visually-hidden"
          aria-label="选择封面图片"
          onChange={(event) => void handleCoverFile(event.target.files?.[0])}
        />

        <input
          className="life-editor-title"
          value={title}
          onChange={(event) => setTitle(event.target.value)}
          placeholder="无标题"
          aria-label="文章标题"
        />

        <div className="life-editor-meta">
          <input
            type="date"
            className="life-editor-date"
            value={date}
            onChange={(event) => setDate(event.target.value)}
            aria-label="文章日期"
          />
          <div className="life-editor-tags">
            {tags.map((tag) => (
              <span className="life-tag life-editor-tag" key={tag}>
                {tag}
                <button
                  type="button"
                  aria-label={`移除标签${tag}`}
                  onClick={() => setTags(tags.filter((item) => item !== tag))}
                >
                  <X size={11} strokeWidth={2.2} />
                </button>
              </span>
            ))}
            <input
              className="life-tag-input"
              value={tagDraft}
              onChange={(event) => setTagDraft(event.target.value)}
              onKeyDown={handleTagKeyDown}
              onBlur={addTag}
              placeholder="添加标签，回车确认"
              aria-label="添加标签"
            />
          </div>
        </div>

        {!id || loadedId === id ? (
          <RichTextEditor
            key={id ?? 'new'}
            value={content}
            onChange={setContent}
            onImageError={setError}
          />
        ) : (
          <div className="life-editor-loading">文章加载中…</div>
        )}
      </div>
    </div>
  )
}
