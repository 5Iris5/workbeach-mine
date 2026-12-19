import { useRef, useState } from 'react'
import { Check, Image as ImageIcon, Pencil, PenLine, Upload, X } from 'lucide-react'
import type { NoteInput } from '@workbeach/shared'
import { compressImage } from '../../life/logic'
import { parseTagsInput } from '../logic'

export interface NoteFormInitial {
  title?: string
  content: string
  tags: string[]
  imageUrl?: string
}

interface NoteFormPanelProps {
  mode: 'create' | 'edit'
  initial?: NoteFormInitial
  onCancel: () => void
  onSubmit: (input: NoteInput) => Promise<void>
}

function friendlyError(cause: unknown): string {
  if (cause instanceof Error) {
    if (/quota|storage/i.test(cause.message)) return '本地存储空间不足，试试换一张更小的图片'
    return cause.message
  }
  return '保存失败，请重试'
}

/** 卡片内轻量表单面板：新建与编辑共用，保存为一条记录才写入 Note */
export function NoteFormPanel({ mode, initial, onCancel, onSubmit }: NoteFormPanelProps) {
  const [title, setTitle] = useState(initial?.title ?? '')
  const [content, setContent] = useState(initial?.content ?? '')
  const [tagsText, setTagsText] = useState((initial?.tags ?? []).join(', '))
  const [imageUrl, setImageUrl] = useState(initial?.imageUrl ?? '')
  const [error, setError] = useState('')
  const [saving, setSaving] = useState(false)
  const fileRef = useRef<HTMLInputElement>(null)

  const isCreate = mode === 'create'

  async function handleImageChange(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    setError('')
    try {
      setImageUrl(await compressImage(file))
    } catch (cause) {
      setError(friendlyError(cause))
    }
  }

  async function handleSave() {
    const nextContent = content.trim()
    if (!nextContent) {
      setError('内容不能为空')
      return
    }
    setSaving(true)
    setError('')
    try {
      await onSubmit({
        title: title.trim() || null,
        content: nextContent,
        tags: parseTagsInput(tagsText),
        imageUrl: imageUrl || null,
      })
      onCancel()
    } catch (cause) {
      setError(friendlyError(cause))
    } finally {
      setSaving(false)
    }
  }

  return (
    <article className={`insp-card insp-card-editing${isCreate ? ' insp-card-create' : ''}`}>
      <div className="insp-edit-head">
        <span className="insp-edit-heading">
          {isCreate ? (
            <PenLine size={13} strokeWidth={1.9} />
          ) : (
            <Pencil size={13} strokeWidth={1.9} />
          )}
          {isCreate ? '新建灵感' : '编辑灵感'}
        </span>
        <button
          type="button"
          className="insp-icon-btn"
          aria-label={isCreate ? '取消新建' : '取消编辑'}
          onClick={onCancel}
        >
          <X size={14} strokeWidth={2} />
        </button>
      </div>

      <div className="insp-edit-body">
        <div className="insp-edit-cover-row">
          <div className="insp-edit-cover-preview">
            {imageUrl ? (
              <img src={imageUrl} alt="封面预览" />
            ) : (
              <ImageIcon size={18} strokeWidth={1.6} />
            )}
          </div>
          <div className="insp-edit-cover-actions">
            <button
              type="button"
              className="insp-cover-btn"
              onClick={() => fileRef.current?.click()}
            >
              <Upload size={12} strokeWidth={1.9} /> {imageUrl ? '更换图片' : '添加图片'}
            </button>
            {imageUrl && (
              <button
                type="button"
                className="insp-cover-btn is-muted"
                onClick={() => setImageUrl('')}
              >
                移除
              </button>
            )}
            <input
              ref={fileRef}
              type="file"
              accept="image/*"
              hidden
              onChange={(event) => void handleImageChange(event)}
            />
          </div>
        </div>

        <label className="insp-edit-field">
          <span>标题</span>
          <input
            value={title}
            onChange={(event) => setTitle(event.target.value)}
            placeholder="给它起个名字（可选）"
            aria-label="灵感标题"
          />
        </label>

        <label className="insp-edit-field">
          <span>正文</span>
          <textarea
            value={content}
            onChange={(event) => setContent(event.target.value)}
            rows={4}
            placeholder="写下这一刻的想法"
            aria-label="灵感正文"
          />
        </label>

        <label className="insp-edit-field">
          <span>标签</span>
          <input
            value={tagsText}
            onChange={(event) => setTagsText(event.target.value)}
            placeholder="逗号分隔，如 生活, 想法"
            aria-label="灵感标签"
          />
        </label>

        {error && <p className="insp-edit-error">{error}</p>}

        <div className="insp-edit-actions">
          <button type="button" className="insp-btn-ghost" onClick={onCancel}>
            取消
          </button>
          <button
            type="button"
            className="insp-btn-primary"
            disabled={saving}
            onClick={() => void handleSave()}
          >
            <Check size={13} strokeWidth={2.2} />
            {saving ? '保存中…' : isCreate ? '保存为一条记录' : '保存'}
          </button>
        </div>
      </div>
    </article>
  )
}
