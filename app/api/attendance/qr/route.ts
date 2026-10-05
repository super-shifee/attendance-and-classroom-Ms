import { AttendanceSession } from '@/lib/models'
import { createQr, error, json, lecturerId, sessionIdSchema, requireDb } from '@/lib/attendance-api'
export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const body = await request.json().catch(() => ({})); const parsed = sessionIdSchema.safeParse(body.sessionId)
  if (!parsed.success) return error('Invalid sessionId')
  const ownerId = lecturerId(request); const now = new Date()
  const session = await AttendanceSession.findOne({ _id: parsed.data, ...(ownerId ? { lecturerId: ownerId } : {}) })
  if (!session) return error('Attendance session not found for this lecturer', 404)
  if (session.status !== 'ACTIVE') return error(`Attendance session is ${session.status.toLowerCase()}`, 410)
  if (session.expiresAt <= now) { await AttendanceSession.updateOne({ _id: session._id }, { $set: { status: 'EXPIRED' } }); return error('Attendance session expired', 410) }
  const token = await createQr(session); return json({ token, expiresAt: session.expiresAt, sessionId: String(session._id) })
}
