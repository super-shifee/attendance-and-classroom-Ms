import { NextResponse } from 'next/server'
import { z } from 'zod'
import { requireDb } from '@/lib/attendance-api'
import { authenticateLecturer } from '@/lib/lecturer-auth'
import { LECTURER_SESSION_COOKIE, SESSION_TTL_SECONDS, signLecturerSession } from '@/lib/lecturer-session'
import { consumeSignInAttempt } from '@/lib/sign-in-rate-limit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const loginSchema = z.object({
  email: z.string().trim().min(3).max(200),
  password: z.string().min(1).max(200),
})

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const networkAttempt = await consumeSignInAttempt(request)
  if (!networkAttempt.allowed) {
    return NextResponse.json(
      { error: 'Too many sign-in attempts from this network. Try again later.' },
      { status: 429, headers: { 'Retry-After': String(networkAttempt.retryAfterSeconds) } },
    )
  }

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }
  const parsed = loginSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter your email and password.' }, { status: 400 })

  const signIn = await authenticateLecturer(parsed.data.email, parsed.data.password)
  if (signIn.status === 'locked') {
    return NextResponse.json(
      { error: 'Too many failed sign-in attempts. Try again later.' },
      { status: 429, headers: { 'Retry-After': String(signIn.retryAfterSeconds) } },
    )
  }
  if (signIn.status === 'invalid') return NextResponse.json({ error: 'Email or password is incorrect.' }, { status: 401 })

  const token = signLecturerSession(signIn.userId)
  if (!token) return NextResponse.json({ error: 'Lecturer sign-in is not configured. Set BETTER_AUTH_SECRET on the server.' }, { status: 503 })

  const { _id, fullName, staffId, campus } = signIn.lecturer
  const response = NextResponse.json({ lecturer: { _id: String(_id), fullName, staffId, campus } })
  response.cookies.set(LECTURER_SESSION_COOKIE, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: SESSION_TTL_SECONDS,
  })
  return response
}
