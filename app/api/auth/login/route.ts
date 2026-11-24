import { NextResponse } from 'next/server'
import { z } from 'zod'
import { createUserSession, isSameOriginRequest, SESSION_COOKIE, sessionCookieOptions, verifyPassword } from '@/lib/auth'
import { connectDb, User } from '@/lib/models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const loginSchema = z.object({ email: z.string().trim().email().max(254), password: z.string().min(1).max(128) })
const attempts = new Map<string, { count: number; expiresAt: number }>()

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  const ip = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown'
  const bucket = attempts.get(ip)
  if (bucket && bucket.expiresAt > Date.now() && bucket.count >= 10) return NextResponse.json({ error: 'Too many sign-in attempts. Try again in 15 minutes.' }, { status: 429 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }) }
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid email and password.' }, { status: 400 })
  try {
    await connectDb()
    const user = await User.findOne({ email: parsed.data.email.toLowerCase(), role: { $in: ['LECTURER', 'ADMIN'] } }).select('_id name email role passwordHash').lean()
    const valid = user?.passwordHash ? await verifyPassword(parsed.data.password, user.passwordHash) : false
    if (!valid || !user) {
      const current = attempts.get(ip)
      attempts.set(ip, current && current.expiresAt > Date.now() ? { ...current, count: current.count + 1 } : { count: 1, expiresAt: Date.now() + 15 * 60 * 1000 })
      return NextResponse.json({ error: 'Email or password is incorrect.' }, { status: 401 })
    }
    attempts.delete(ip)
    const token = await createUserSession(String(user._id))
    const response = NextResponse.json({ user: { name: user.name, email: user.email, role: user.role }, redirectTo: user.role === 'ADMIN' ? '/admin' : '/lecturer/notifications' })
    response.cookies.set(SESSION_COOKIE, token, sessionCookieOptions())
    return response
  } catch (error) {
    console.error('[auth] sign-in failed', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Sign-in is temporarily unavailable.' }, { status: 503 })
  }
}
