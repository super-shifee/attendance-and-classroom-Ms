import { createHash, randomBytes } from 'node:crypto'
import { cookies, headers } from 'next/headers'
import { getSql } from '@/lib/db'
import type { Role } from './actor'

export const SESSION_COOKIE = 'attendly_session'
export const SESSION_TTL_MS = 8 * 60 * 60 * 1000
export const SESSION_ABSOLUTE_MS = 7 * 24 * 60 * 60 * 1000
const SLIDE_INTERVAL_MS = 60 * 1000

export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')

function cookieOptions(expires: Date) {
  // The v0 preview embeds the app in a cross-site iframe, which requires
  // SameSite=None; Secure. Deployed production is first-party, so Lax is used.
  const embeddedPreview = process.env.NODE_ENV !== 'production'
  return {
    httpOnly: true,
    secure: true,
    sameSite: embeddedPreview ? ('none' as const) : ('lax' as const),
    path: '/',
    expires,
  }
}

export async function createSession(userId: string, role: Role) {
  const sql = getSql()
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS)
  const requestHeaders = await headers()
  const forwarded = requestHeaders.get('x-forwarded-for')
  const ipAddress = forwarded?.split(',')[0]?.trim() || requestHeaders.get('x-real-ip')?.trim() || null
  const userAgent = requestHeaders.get('user-agent')?.slice(0, 300) || null
  await sql`insert into public.auth_sessions (user_id, token_hash, role_snapshot, expires_at, ip_address, user_agent)
    values (${userId}, ${hashToken(token)}, ${role}, ${expiresAt}, ${ipAddress}, ${userAgent})`
  const store = await cookies()
  store.set(SESSION_COOKIE, token, cookieOptions(expiresAt))
  return { token, expiresAt }
}

export async function clearSessionCookie() {
  const store = await cookies()
  store.set(SESSION_COOKIE, '', { ...cookieOptions(new Date(0)), maxAge: 0 })
}

export type SessionRecord = {
  sessionId: string
  userId: string
  name: string
  email: string
  role: Role
  status: string
  departmentId: string | null
}

export async function readSession(): Promise<SessionRecord | null> {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (!token) return null
  const sql = getSql()
  const [row] = await sql`select s.id as session_id, s.user_id, s.expires_at, s.created_at as session_created_at,
      s.last_seen_at, s.revoked_at, u.name, u.email, u.role, u.status, u.department_id
    from public.auth_sessions s
    join public.users u on u.id = s.user_id
    where s.token_hash = ${hashToken(token)}
    limit 1`
  if (!row || row.revoked_at || row.status !== 'ACTIVE') return null

  const now = Date.now()
  const absoluteDeadline = new Date(row.session_created_at).getTime() + SESSION_ABSOLUTE_MS
  const deadline = Math.min(new Date(row.expires_at).getTime(), absoluteDeadline)
  if (now >= deadline) return null

  if (now - new Date(row.last_seen_at).getTime() > SLIDE_INTERVAL_MS) {
    const nextExpiry = new Date(Math.min(now + SESSION_TTL_MS, absoluteDeadline))
    await sql`update public.auth_sessions set expires_at = ${nextExpiry}, last_seen_at = now()
      where id = ${row.session_id} and revoked_at is null`.catch(() => undefined)
  }

  return {
    sessionId: row.session_id,
    userId: row.user_id,
    name: row.name,
    email: row.email,
    role: row.role as Role,
    status: row.status,
    departmentId: row.department_id ?? null,
  }
}

export async function revokeCurrentSession() {
  const store = await cookies()
  const token = store.get(SESSION_COOKIE)?.value
  if (token) {
    const sql = getSql()
    await sql`update public.auth_sessions set revoked_at = now() where token_hash = ${hashToken(token)} and revoked_at is null`.catch(() => undefined)
  }
  await clearSessionCookie()
}

export async function revokeUserSessions(userId: string, exceptSessionId?: string) {
  const sql = getSql()
  if (exceptSessionId) {
    await sql`update public.auth_sessions set revoked_at = now() where user_id = ${userId} and revoked_at is null and id <> ${exceptSessionId}`
  } else {
    await sql`update public.auth_sessions set revoked_at = now() where user_id = ${userId} and revoked_at is null`
  }
}
