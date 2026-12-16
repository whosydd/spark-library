export type UserRole = 'registered' | 'reviewer'

export const DEFAULT_USER_ROLE: UserRole = 'registered'

export function resolveUserRole(value: unknown): UserRole {
  return value === 'reviewer' ? 'reviewer' : DEFAULT_USER_ROLE
}
