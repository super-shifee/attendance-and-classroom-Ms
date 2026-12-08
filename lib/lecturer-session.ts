import { createHmac, timingSafeEqual } from 'node:crypto'

export const LECTURER_SESSION_COOKIE = 'attendly_lecturer_session'
export const SESSION_TTL_SECONDS = 8 * 60 * 60

const sessionSecret = () => process.env.BETTER_AUTH_SECRET?.trim() || ''
const sign = (payload: string, key: string) => createHmac('sha256', key).update(`lecturer-session:${payload}`).digest('base64url')

export function signLecturerSession(userId: string, nowMs = Date.now(), key = sessionSecret()): string | null {
  if (!key) return null
  const payload = Buffer.from(JSON.stringify({ uid: userId, exp: Math.floor(nowMs / 1000) + SESSION_TTL_SECONDS })).toString('base64url')
  return `${payload}.${sign(payload, key)}`
}

export function readLecturerSession(token: string, nowMs = Date.now(), key = sessionSecret()): string | null {
  if (!key || !token) return null
  const [payload, providedSignature, extra] = token.split('.')
  if (!payload || !providedSignature || extra !== undefined) return null

  const expected = Buffer.from(sign(payload, key))
  const provided = Buffer.from(providedSignature)
  if (expected.length !== provided.length || !timingSafeEqual(expected, provided)) return null

  try {
    const claims = JSON.parse(Buffer.from(payload, 'base64url').toString())
    if (typeof claims.uid !== 'string' || typeof claims.exp !== 'number' || claims.exp * 1000 <= nowMs) return null
    return claims.uid
  } catch {
    return null
  }
}

export function readCookie(header: string | null, name: string): string {
  if (!header) return ''
  for (const part of header.split(';')) {
    const [key, ...value] = part.trim().split('=')
    if (key === name) return value.join('=')
  }
  return ''
}
