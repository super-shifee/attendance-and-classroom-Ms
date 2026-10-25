import { AttendanceSession } from '@/lib/models'
import { createQr, error, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  // APP_URL is the explicit public origin for QR links. Vercel's automatic
  // production URL can point at a different deployment or stale project alias.
  const configuredOrigin = process.env.APP_URL ?? (
    process.env.VERCEL_PROJECT_PRODUCTION_URL
      ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`
      : undefined
  )
  const appUrl = configuredOrigin?.trim().replace(/^['"]|['"]$/g, '').replace(/\/$/, '')
  let publicUrl: URL
  try {
    if (!appUrl) throw new Error('Production origin is missing')
    publicUrl = new URL(appUrl)
    if (publicUrl.protocol !== 'https:') throw new Error('Attendance URL must use HTTPS')
    if (publicUrl.username || publicUrl.password || publicUrl.search || publicUrl.hash) throw new Error('Attendance URL must be a clean origin')
    if (publicUrl.hostname === 'localhost' || publicUrl.hostname === '127.0.0.1' || publicUrl.hostname.endsWith('.v0.build') || publicUrl.hostname.endsWith('.v0.app')) throw new Error('Attendance URL must use the public production domain')
  } catch {
    return error('The production attendance URL is not configured. Set APP_URL to the public HTTPS domain.', 503)
  }
  const body = await request.json(); const parsed = sessionIdSchema.safeParse(body.sessionId)
  if (!parsed.success) return error('Invalid sessionId')
  const session = await AttendanceSession.findOne({ _id: parsed.data, status: 'OPEN' })
  if (!session) return error('Open session not found', 404)
  if (session.expiresAt <= new Date()) return error('Session has expired', 410)
  const token = await createQr(session)
  return json({ token, url: `${publicUrl.origin}/attendance?token=${encodeURIComponent(token)}`, expiresAt: session.expiresAt, sessionId: session._id })
}
