import { useRef, useState, type ReactNode } from 'react'
import { EditorContent, useEditor, type Editor } from '@tiptap/react'
import StarterKit from '@tiptap/starter-kit'
import Image from '@tiptap/extension-image'
import Placeholder from '@tiptap/extension-placeholder'
import {
  Bold,
  Code2,
  Heading1,
  Heading2,
  ImagePlus,
  Italic,
  List,
  ListOrdered,
  Minus,
  Pilcrow,
  Quote,
  Redo2,
  Strikethrough,
  Undo2,
} from 'lucide-react'
import { compressImage } from '../logic'

interface RichTextEditorProps {
  value: string
  onChange: (html: string) => void
  onImageError?: (message: string) => void
}

interface ToolButtonProps {
  icon: ReactNode
  label: string
  active?: boolean
  disabled?: boolean
  onClick: () => void
}

function ToolButton({ icon, label, active, disabled, onClick }: ToolButtonProps) {
  return (
    <button
      type="button"
      className={`life-tool-btn${active ? ' is-active' : ''}`}
      aria-label={label}
      aria-pressed={active}
      disabled={disabled}
      onMouseDown={(event) => event.preventDefault()}
      onClick={onClick}
    >
      {icon}
    </button>
  )
}

export function RichTextEditor({ value, onChange, onImageError }: RichTextEditorProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [uploading, setUploading] = useState(false)

  const editor = useEditor({
    // TipTap v3 默认不在每次 transaction 重渲染，工具栏 active/disabled 需显式开启
    shouldRerenderOnTransaction: true,
    extensions: [
      StarterKit,
      Image.configure({ inline: false, allowBase64: true }),
      Placeholder.configure({ placeholder: '从这里开始写点什么……' }),
    ],
    content: value,
    editorProps: {
      attributes: { class: 'life-prose life-prose-editor', 'aria-label': '文章正文' },
    },
    onUpdate: ({ editor: current }) => onChange(current.getHTML()),
  })

  async function handleImageFile(file: File | undefined) {
    if (!file || !editor) return
    setUploading(true)
    try {
      const src = await compressImage(file)
      editor.chain().focus().setImage({ src }).run()
    } catch {
      onImageError?.('图片处理失败，请换一张试试')
    } finally {
      setUploading(false)
      if (fileRef.current) fileRef.current.value = ''
    }
  }

  if (!editor) return <div className="life-editor-loading">编辑器加载中…</div>

  const run = (action: (chain: ReturnType<Editor['chain']>) => void) => {
    action(editor.chain().focus())
  }

  return (
    <div className="life-richtext">
      <div className="life-toolbar" role="toolbar" aria-label="正文格式">
        <ToolButton
          icon={<Pilcrow size={16} strokeWidth={1.9} />}
          label="正文"
          active={editor.isActive('paragraph')}
          onClick={() => run((c) => c.setParagraph().run())}
        />
        <ToolButton
          icon={<Heading1 size={16} strokeWidth={1.9} />}
          label="一级标题"
          active={editor.isActive('heading', { level: 1 })}
          onClick={() => run((c) => c.toggleHeading({ level: 1 }).run())}
        />
        <ToolButton
          icon={<Heading2 size={16} strokeWidth={1.9} />}
          label="二级标题"
          active={editor.isActive('heading', { level: 2 })}
          onClick={() => run((c) => c.toggleHeading({ level: 2 }).run())}
        />
        <span className="life-toolbar-divider" />
        <ToolButton
          icon={<Bold size={16} strokeWidth={2.1} />}
          label="加粗"
          active={editor.isActive('bold')}
          onClick={() => run((c) => c.toggleBold().run())}
        />
        <ToolButton
          icon={<Italic size={16} strokeWidth={1.9} />}
          label="斜体"
          active={editor.isActive('italic')}
          onClick={() => run((c) => c.toggleItalic().run())}
        />
        <ToolButton
          icon={<Strikethrough size={16} strokeWidth={1.9} />}
          label="删除线"
          active={editor.isActive('strike')}
          onClick={() => run((c) => c.toggleStrike().run())}
        />
        <span className="life-toolbar-divider" />
        <ToolButton
          icon={<List size={16} strokeWidth={1.9} />}
          label="无序列表"
          active={editor.isActive('bulletList')}
          onClick={() => run((c) => c.toggleBulletList().run())}
        />
        <ToolButton
          icon={<ListOrdered size={16} strokeWidth={1.9} />}
          label="有序列表"
          active={editor.isActive('orderedList')}
          onClick={() => run((c) => c.toggleOrderedList().run())}
        />
        <ToolButton
          icon={<Quote size={16} strokeWidth={1.9} />}
          label="引用"
          active={editor.isActive('blockquote')}
          onClick={() => run((c) => c.toggleBlockquote().run())}
        />
        <ToolButton
          icon={<Code2 size={16} strokeWidth={1.9} />}
          label="代码块"
          active={editor.isActive('codeBlock')}
          onClick={() => run((c) => c.toggleCodeBlock().run())}
        />
        <ToolButton
          icon={<Minus size={16} strokeWidth={1.9} />}
          label="分割线"
          onClick={() => run((c) => c.setHorizontalRule().run())}
        />
        <span className="life-toolbar-divider" />
        <ToolButton
          icon={<ImagePlus size={16} strokeWidth={1.9} />}
          label="插入图片"
          disabled={uploading}
          onClick={() => fileRef.current?.click()}
        />
        <input
          ref={fileRef}
          type="file"
          accept="image/*"
          className="life-visually-hidden"
          aria-label="选择正文图片"
          onChange={(event) => void handleImageFile(event.target.files?.[0])}
        />
        <span className="life-toolbar-spacer" />
        <ToolButton
          icon={<Undo2 size={16} strokeWidth={1.9} />}
          label="撤销"
          disabled={!editor.can().undo()}
          onClick={() => run((c) => c.undo().run())}
        />
        <ToolButton
          icon={<Redo2 size={16} strokeWidth={1.9} />}
          label="重做"
          disabled={!editor.can().redo()}
          onClick={() => run((c) => c.redo().run())}
        />
      </div>

      <EditorContent editor={editor} />
    </div>
  )
}
