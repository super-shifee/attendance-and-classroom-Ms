import { NextResponse } from 'next/server'
import { LECTURER_SESSION_COOKIE } from '@/lib/lecturer-session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  const response = NextResponse.json({ signedOut: true })
  response.cookies.set(LECTURER_SESSION_COOKIE, '', {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    path: '/',
    maxAge: 0,
  })
  return response
}
