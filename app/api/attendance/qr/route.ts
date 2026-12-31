import { createQr, error, isExpired, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'
import { PublicUrlConfigurationError, attendanceUrl } from '@/lib/public-url'
import { getSql } from '@/lib/db'
import { mapSession } from '@/lib/rows'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = await requireApiActor(['LECTURER', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    attendanceUrl('validation-token', request)
  } catch (cause) {
    const message = cause instanceof PublicUrlConfigurationError ? cause.message : 'APP_URL is invalid.'
    console.warn('[attendance] QR origin validation failed', { message, hasAppUrl: Boolean(process.env.APP_URL) })
    return error(`The production attendance URL is not configured. ${message} Set APP_URL to the public HTTPS domain.`, 503)
  }
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = sessionIdSchema.safeParse((body as any)?.sessionId)
  if (!parsed.success) return error('Invalid sessionId')
  const sql = getSql()
  const [row] = await sql`select s.*, c.lecturer_id as course_lecturer_id
    from public.attendance_sessions s join public.courses c on c.id = s.course_id
    where s.id = ${parsed.data} and s.status = 'OPEN' limit 1`
  if (!row) return error('Open session not found', 404)
  if (actor.user.role === 'LECTURER') {
    if (!actor.lecturer || String(row.course_lecturer_id) !== String(actor.lecturer.id)) {
      return error('You can only generate QR codes for your own courses.', 403)
    }
  }
  const session = mapSession(row)
  if (isExpired(session.expiresAt)) return error('Session has expired', 410)
  const token = await createQr(session)
  return json({ token, url: attendanceUrl(token, request), expiresAt: session.expiresAt, sessionId: session._id })
}
