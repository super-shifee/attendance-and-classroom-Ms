import { NextResponse } from 'next/server'
import { isSameOriginRequest, revokeUserSession, SESSION_COOKIE, sessionCookieOptions } from '@/lib/auth'
import { cookies } from 'next/headers'

export const runtime = 'nodejs'

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  try {
    await revokeUserSession((await cookies()).get(SESSION_COOKIE)?.value)
    const response = NextResponse.json({ ok: true })
    response.cookies.set(SESSION_COOKIE, '', { ...sessionCookieOptions(), maxAge: 0 })
    return response
  } catch {
    return NextResponse.json({ error: 'Could not sign out.' }, { status: 503 })
  }
}
