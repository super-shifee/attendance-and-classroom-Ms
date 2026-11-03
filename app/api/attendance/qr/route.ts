import { AttendanceSession } from '@/lib/models'
import { createQr, error, isExpired, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'
import { PublicUrlConfigurationError, attendanceUrl } from '@/lib/public-url'
import { requireRole } from '@/lib/authorization'

export async function POST(request: Request) {
  const authorization = await requireRole(['LECTURER', 'ADMIN'])
  if (authorization.error) return authorization.error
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
  const session = await AttendanceSession.findOne({ _id: parsed.data, status: 'OPEN' })
  if (!session) return error('Open session not found', 404)
  if (isExpired(session.expiresAt)) return error('Session has expired', 410)
  const token = await createQr(session)
  return json({ token, url: attendanceUrl(token, request), expiresAt: session.expiresAt, sessionId: session._id })
}
