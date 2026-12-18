export type ChatRole = 'user' | 'assistant'

export interface ChatMessage {
  id: string
  role: ChatRole
  content: string
  createdAt: string
  userId: string
}

export interface ChatSession {
  id: string
  title: string
  createdAt: string
  updatedAt: string
  userId: string
}
