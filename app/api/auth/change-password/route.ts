import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql } from '@/lib/db'
import { requireAnyApiActor, isDenied } from '@/lib/auth/guards'
import { verifyPassword } from '@/lib/auth/password'
import { setUserPassword } from '@/lib/auth/invites'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ currentPassword: z.string().min(1).max(200), newPassword: z.string().min(1).max(200) })

export async function POST(request: Request) {
  const guard = await requireAnyApiActor()
  if (isDenied(guard)) return guard
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter your current and new password.' }, { status: 400 })
  const sql = getSql()
  const [user] = await sql`select password_hash from public.users where id = ${guard.user.id} limit 1`
  const valid = await verifyPassword(parsed.data.currentPassword, user?.password_hash)
  if (!valid) return NextResponse.json({ error: 'Your current password is incorrect.' }, { status: 400 })
  const result = await setUserPassword(guard.user.id, parsed.data.newPassword, guard.sessionId)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: 400 })
  return NextResponse.json({ ok: true })
}
