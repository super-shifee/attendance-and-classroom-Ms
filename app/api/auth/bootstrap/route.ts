import { NextResponse } from 'next/server'
import { z } from 'zod'
import { hashPassword, isSameOriginRequest, safeSecretEquals } from '@/lib/auth'
import { connectDb, User } from '@/lib/models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254), password: z.string().min(12).max(128), setupToken: z.string().min(1).max(256) })

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid administrator setup details.' }, { status: 400 })
  const setupToken = process.env.AUTH_BOOTSTRAP_TOKEN
  if (!setupToken || setupToken.length < 32 || !safeSecretEquals(parsed.data.setupToken, setupToken)) return NextResponse.json({ error: 'Administrator setup is unavailable or the setup token is invalid.' }, { status: 403 })
  try {
    await connectDb()
    if (await User.exists({ role: 'ADMIN', passwordHash: { $regex: '^scrypt\\.v1\\$' } })) return NextResponse.json({ error: 'An administrator account is already configured. Sign in instead.' }, { status: 409 })
    const email = parsed.data.email.toLowerCase()
    const passwordHash = await hashPassword(parsed.data.password)
    const existingUser = await User.findOne({ email }).select('_id role').lean()
    if (existingUser && existingUser.role !== 'ADMIN') return NextResponse.json({ error: 'That email is already assigned to a non-administrator account.' }, { status: 409 })
    if (existingUser) {
      await User.updateOne({ _id: existingUser._id, role: 'ADMIN' }, { $set: { name: parsed.data.name, passwordHash } })
    } else {
      await User.create({ name: parsed.data.name, email, role: 'ADMIN', passwordHash })
    }
    return NextResponse.json({ ok: true, message: 'Administrator account is ready. Sign in to continue.' }, { status: 201 })
  } catch (error) {
    console.error('[auth] administrator bootstrap failed', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Administrator setup is temporarily unavailable.' }, { status: 503 })
  }
}
