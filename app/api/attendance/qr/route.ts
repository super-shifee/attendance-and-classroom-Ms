import { createQr, error, isExpired, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'
import { PublicUrlConfigurationError, attendanceUrl } from '@/lib/public-url'
import { getSql } from '@/lib/db'
import { mapSession } from '@/lib/rows'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    attendanceUrl('validation-token', request)
  } catch (cause) {
    const message = cause instanceof PublicUrlConfigurationError ? cause.message : 'APP_URL is invalid.'
    console.warn('[attendance] QR origin validation failed', { message, hasAppUrl: Boolean(process.env.APP_URL), hasForwardedHost: Boolean(request.headers.get('x-forwarded-host') || request.headers.get('host')) })
    return error(`The production attendance URL is not configured. ${message} Set APP_URL to the public HTTPS domain.`, 503)
  }
  const body = await request.json(); const parsed = sessionIdSchema.safeParse(body.sessionId)
  if (!parsed.success) return error('Invalid sessionId')
  const sql = getSql()
  const [row] = await sql`select * from public.attendance_sessions where id = ${parsed.data} and status = 'OPEN' limit 1`
  if (!row) return error('Open session not found', 404)
  const session = mapSession(row)
  if (isExpired(session.expiresAt)) return error('Session has expired', 410)
  const token = await createQr(session)
  return json({ token, url: attendanceUrl(token, request), expiresAt: session.expiresAt, sessionId: session._id })
}
