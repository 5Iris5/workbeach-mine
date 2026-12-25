export interface AuthUser {
  id: string
  username: string
  displayName: string | null
  avatarUrl: string | null
  authMode: 'dev' | 'cookie'
}

export interface LoginPayload {
  username: string
  password: string
}

export interface UserProfilePatch {
  displayName?: string | null
  avatarUrl?: string | null
}
