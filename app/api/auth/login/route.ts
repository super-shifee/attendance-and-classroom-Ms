import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDbConfigError, getSql } from '@/lib/db'
import { verifyPassword } from '@/lib/auth/password'
import { createSession } from '@/lib/auth/session'
import { checkLoginLock, clearLoginFailures, recordLoginFailure } from '@/lib/auth/rate-limit'
import { roleHome, type Role } from '@/lib/auth/actor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// A valid-format hash that can never match a real password; keeps failed lookups
// for unknown emails roughly as slow as failed lookups for known accounts.
const DUMMY_HASH = 'scrypt$16384$8$1$6b849657f6ed6147c2e24eb0cb67e976$b7fad3dc5928ddbdecf0521da5c1a66a4f7097d38be91b11dc2e563353919f34480fd9791d4e2a2033b0ca3fd7073ff28683f205ea377b34b631726f760d9815'

const schema = z.object({
  email: z.string().trim().email().max(320),
  password: z.string().min(1).max(200),
})

export async function POST(request: Request) {
  if (getDbConfigError()) return NextResponse.json({ error: 'Database is not configured.' }, { status: 503 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    const emailInvalid = parsed.error.issues.some((issue) => issue.path[0] === 'email')
    return NextResponse.json(
      { error: emailInvalid ? 'Enter a valid email address.' : 'Enter your email and password.' },
      { status: 400 },
    )
  }

  const email = parsed.data.email.toLowerCase()
  const ip = request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || request.headers.get('x-real-ip')?.trim() || 'unknown'
  try {
    const lock = await checkLoginLock(email, ip)
    if (lock.locked) {
      return NextResponse.json({ error: lock.message },
        { status: 429, headers: lock.retryAfterSeconds ? { 'retry-after': String(lock.retryAfterSeconds) } : undefined })
    }

    const sql = getSql()
    const [user] = await sql`select id, name, email, role, status, password_hash
      from public.users where lower(email) = ${email} limit 1`
    const valid = await verifyPassword(parsed.data.password, user?.password_hash ?? DUMMY_HASH)
    if (!user || !valid) {
      await recordLoginFailure(email, ip).catch(() => undefined)
      return NextResponse.json({ error: 'Invalid email or password.' }, { status: 401 })
    }
    if (user.status !== 'ACTIVE') {
      return NextResponse.json({ error: 'This account is disabled. Contact your administrator.' }, { status: 403 })
    }
    await clearLoginFailures(email).catch(() => undefined)
    await createSession(String(user.id), user.role as Role)
    await sql`update public.users set last_login_at = now() where id = ${user.id}`
    return NextResponse.json({ redirect: roleHome(user.role), user: { name: user.name, role: user.role } })
  } catch (cause) {
    console.error('[auth] login failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'Sign in is temporarily unavailable. Try again shortly.' }, { status: 503 })
  }
}
