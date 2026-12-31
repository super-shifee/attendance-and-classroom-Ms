import { NextResponse } from 'next/server'
import { z } from 'zod'
import { acceptInvite } from '@/lib/auth/invites'
import { roleHome } from '@/lib/auth/actor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ token: z.string().min(20).max(200), password: z.string().min(1).max(200) })

export async function POST(request: Request) {
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Invalid or expired link.' }, { status: 400 })
  const result = await acceptInvite(parsed.data.token, parsed.data.password)
  if (!result.ok) return NextResponse.json({ error: result.error }, { status: result.status })
  return NextResponse.json({ ok: true, redirect: `${roleHome(result.role)}?welcome=1` })
}
