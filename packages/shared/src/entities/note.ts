export interface Note {
  id: string
  title?: string
  content: string
  imageUrl?: string
  tags?: string[]
  pinned: boolean
  createdAt: string
  updatedAt: string
  userId: string
}

export interface NoteInput {
  title?: string | null
  content?: string
  imageUrl?: string | null
  tags?: string[]
  pinned?: boolean
}

export interface NoteQuery {
  q?: string
  tag?: string
  date?: string
  from?: string
  to?: string
  limit?: number
}
