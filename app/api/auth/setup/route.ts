import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDbConfigError, getSql } from '@/lib/db'
import { hashPassword, passwordProblem } from '@/lib/auth/password'
import { createSession } from '@/lib/auth/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
})

/** One-time first administrator creation. Closes permanently once any ADMIN exists. */
export async function POST(request: Request) {
  if (getDbConfigError()) return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter your name, a valid email, and a password.' }, { status: 400 })
  const problem = passwordProblem(parsed.data.password)
  if (problem) return NextResponse.json({ error: problem }, { status: 400 })

  const email = parsed.data.email.toLowerCase()
  const passwordHash = await hashPassword(parsed.data.password)
  const sql = getSql()
  try {
    const created = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('attendly_first_admin'))`
      const [{ count }] = await tx`select count(*)::int as count from public.users where role = 'ADMIN'`
      if (count > 0) return null
      const [existing] = await tx`select id from public.users where lower(email) = ${email} limit 1`
      if (existing) {
        await tx`update public.users set name = ${parsed.data.name}, role = 'ADMIN', status = 'ACTIVE', password_hash = ${passwordHash}, updated_at = now() where id = ${existing.id}`
        return { id: String(existing.id), email }
      }
      const [user] = await tx`insert into public.users (name, email, role, status, password_hash)
        values (${parsed.data.name}, ${email}, 'ADMIN', 'ACTIVE', ${passwordHash}) returning id, email`
      return { id: String(user.id), email: user.email }
    })
    if (!created) return NextResponse.json({ error: 'Setup is already complete. Sign in instead.' }, { status: 409 })
    await createSession(created.id, 'ADMIN')
    await sql`update public.users set last_login_at = now() where id = ${created.id}`
    return NextResponse.json({ ok: true, redirect: '/admin' }, { status: 201 })
  } catch (cause) {
    console.error('[auth] first-admin setup failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'Setup could not be completed.' }, { status: 500 })
  }
}
