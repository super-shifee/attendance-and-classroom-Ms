import { AttendanceSession, connectDb } from '@/lib/models'
import { createQr, error, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'
export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const configuredUrl = process.env.APP_URL?.trim().replace(/^['"]|['"]$/g, '')
  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim().replace(/^['"]|['"]$/g, '')
  const canonicalProductionUrl = 'https://attendance-and-classroom-fnn2s0mdk-shifrwmek-1856s-projects.vercel.app'
  const appUrl = (configuredUrl || (productionUrl ? `https://${productionUrl}` : canonicalProductionUrl)).replace(/\/$/, '')
  let publicUrl: URL
  try {
    publicUrl = new URL(appUrl)
    if (publicUrl.protocol !== 'https:') throw new Error('Attendance URL must use HTTPS')
  } catch {
    return error('The production attendance URL is not configured. Set APP_URL to the public HTTPS domain.', 503)
  }
  const body = await request.json(); const parsed = sessionIdSchema.safeParse(body.sessionId)
  if (!parsed.success) return error('Invalid sessionId')
  const session = await AttendanceSession.findOne({ _id: parsed.data, status: 'OPEN' })
  if (!session) return error('Open session not found', 404)
  if (session.expiresAt <= new Date()) return error('Session has expired', 410)
  const token = await createQr(session)
  return json({ token, url: `${appUrl}/attendance/${encodeURIComponent(token)}`, expiresAt: session.expiresAt, sessionId: session._id })
}
