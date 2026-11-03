export type AuthRole = 'STUDENT' | 'LECTURER' | 'ADMIN'

export function normalizeLoginId(role: AuthRole, value: string) {
  const compact = value.trim().toUpperCase()
  return role === 'STUDENT' ? compact.replace(/[\s/-]/g, '') : compact
}

export function authEmail(role: AuthRole, id: string) {
  const normalized = normalizeLoginId(role, id).toLowerCase()
  return `${role.toLowerCase()}+${normalized}@auth.attendly.local`
}
