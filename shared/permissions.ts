import type { Role } from './contracts.ts'

export type Permission = 'alerts:acknowledge' | 'predictions:view'

/** The UI uses this to hide actions; the server uses it to refuse them. */
const MATRIX: Record<Role, readonly Permission[]> = {
  operator: ['alerts:acknowledge'],
  engineer: ['alerts:acknowledge', 'predictions:view'],
  administrator: ['alerts:acknowledge', 'predictions:view'],
}
export const can = (role: Role, permission: Permission) => MATRIX[role].includes(permission)
