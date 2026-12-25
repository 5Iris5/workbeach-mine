import {
  API_ENDPOINTS,
  type AuthUser,
  type LoginPayload,
  type UserProfilePatch,
} from '@workbeach/shared'
import { apiFetch } from '../../lib/api-client'

export function fetchMe(): Promise<AuthUser> {
  return apiFetch<AuthUser>(API_ENDPOINTS.authMe)
}

export function login(payload: LoginPayload): Promise<AuthUser> {
  return apiFetch<AuthUser>(API_ENDPOINTS.authLogin, {
    method: 'POST',
    body: JSON.stringify(payload),
  })
}

export async function logout(): Promise<void> {
  await apiFetch<void>(API_ENDPOINTS.authLogout, { method: 'POST' })
}

export function patchMe(payload: UserProfilePatch): Promise<AuthUser> {
  return apiFetch<AuthUser>(API_ENDPOINTS.authMe, {
    method: 'PATCH',
    body: JSON.stringify(payload),
  })
}
