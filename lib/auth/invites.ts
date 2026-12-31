import { randomBytes } from 'node:crypto'
import { getSql } from '@/lib/db'
import { hashPassword, passwordProblem } from './password'
import { hashToken, revokeUserSessions } from './session'

export const INVITE_TTL_MS = 24 * 60 * 60 * 1000

export async function createInvite(userId: string, createdBy: string | null) {
  const sql = getSql()
  const token = randomBytes(32).toString('base64url')
  const expiresAt = new Date(Date.now() + INVITE_TTL_MS)
  await sql.begin(async (tx) => {
    await tx`update public.account_invites set used_at = now() where user_id = ${userId} and used_at is null`
    await tx`insert into public.account_invites (user_id, token_hash, expires_at, created_by)
      values (${userId}, ${hashToken(token)}, ${expiresAt}, ${createdBy})`
  })
  return { token, expiresAt }
}

export async function inviteIsUsable(token: string) {
  const sql = getSql()
  const [row] = await sql`select i.id, i.expires_at, i.used_at, u.email, u.name, u.role
    from public.account_invites i join public.users u on u.id = i.user_id
    where i.token_hash = ${hashToken(token)} limit 1`
  if (!row || row.used_at) return null
  if (new Date(row.expires_at).getTime() <= Date.now()) return null
  return { id: row.id, email: row.email, name: row.name, role: row.role }
}

export type AcceptInviteResult = { ok: true; role: string } | { ok: false; status: number; error: string }

export async function acceptInvite(token: string, password: string): Promise<AcceptInviteResult> {
  const problem = passwordProblem(password)
  if (problem) return { ok: false, status: 400, error: problem }
  const sql = getSql()
  const passwordHash = await hashPassword(password)
  const result = await sql.begin(async (tx) => {
    const [invite] = await tx`select id, user_id, expires_at, used_at from public.account_invites
      where token_hash = ${hashToken(token)} for update`
    if (!invite || invite.used_at || new Date(invite.expires_at).getTime() <= Date.now()) return null
    const [user] = await tx`update public.users set password_hash = ${passwordHash}, status = 'ACTIVE', updated_at = now()
      where id = ${invite.user_id} returning id, role`
    if (!user) return null
    await tx`update public.account_invites set used_at = now() where id = ${invite.id}`
    await tx`update public.auth_sessions set revoked_at = now() where user_id = ${invite.user_id} and revoked_at is null`
    return { role: user.role as string }
  })
  if (!result) return { ok: false, status: 410, error: 'This link is invalid or has expired. Ask your administrator for a new one.' }
  return { ok: true, role: result.role }
}

export async function setUserPassword(userId: string, password: string, keepSessionId?: string) {
  const problem = passwordProblem(password)
  if (problem) return { ok: false as const, error: problem }
  const sql = getSql()
  const passwordHash = await hashPassword(password)
  await sql`update public.users set password_hash = ${passwordHash}, updated_at = now() where id = ${userId}`
  await revokeUserSessions(userId, keepSessionId)
  return { ok: true as const }
}
