import { error, getSessionAvailability, hashToken, isExpired, json, requireDb, toTimestamp } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { iso, mapSession } from '@/lib/rows'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { token } = await request.json()
  if (typeof token !== 'string' || !token.trim()) return error('Invalid attendance link. Please scan the QR code provided by your instructor.', 400)
  const sql = getSql()
  const [qr] = await sql`select id, session_id, course_id, lecturer_id, classroom_id, expires_at from public.qr_tokens where token_hash = ${hashToken(token)} and revoked_at is null limit 1`
  if (!qr) return error('Invalid QR code. Please scan the latest QR code.', 404)
  const now = new Date()
  const qrExpiry = toTimestamp(qr.expires_at)
  if (isExpired(qr.expires_at, now)) {
    console.info('[attendance] QR validation rejected', { reason: 'QR_EXPIRED', sessionId: String(qr.session_id), qrExpiresAt: Number.isFinite(qrExpiry) ? new Date(qrExpiry).toISOString() : 'invalid', now: now.toISOString() })
    return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  }
  const [[sessionRow], [course], [classroom], [lecturer]] = await Promise.all([
    sql`select * from public.attendance_sessions where id = ${qr.session_id} limit 1`,
    sql`select id, code, name from public.courses where id = ${qr.course_id} limit 1`,
    sql`select id, name, campus from public.classrooms where id = ${qr.classroom_id} limit 1`,
    sql`select id, full_name from public.lecturers where id = ${qr.lecturer_id} limit 1`,
  ])
  if (!sessionRow) return error('This attendance session no longer exists.', 404)
  const session = mapSession(sessionRow)
  const availability = getSessionAvailability(session, now)
  console.info('[attendance] QR validation inspected', { sessionId: String(session._id), sessionStatus: session.status, sessionAvailability: availability, qrSessionId: String(qr.session_id), qrCourseId: String(qr.course_id), sessionCourseId: String(session.courseId), startsAt: String(session.startsAt), endsAt: String(session.endsAt), expiresAt: String(session.expiresAt), now: now.toISOString() })
  if (String(qr.course_id) !== String(session.courseId) || String(qr.lecturer_id) !== String(session.lecturerId) || String(qr.classroom_id) !== String(session.classroomId)) return error('This QR code does not belong to the attendance session.', 409)
  if (availability === 'INACTIVE') return error('This attendance session is inactive.', 409)
  if (availability === 'NOT_STARTED') return error('This attendance session has not started yet.', 409)
  if (availability === 'MISSING_DATE') return error('This attendance session has invalid timing data.', 503)
  if (availability === 'EXPIRED') return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  return json({ valid: true, sessionId: session._id, course: { code: course?.code, name: course?.name }, lecturer: { name: lecturer?.full_name }, classroom: { name: classroom?.name, campus: classroom?.campus }, expiresAt: iso(qr.expires_at) })
}
