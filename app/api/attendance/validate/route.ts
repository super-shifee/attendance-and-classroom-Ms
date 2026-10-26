import { AttendanceSession, Classroom, Course, Lecturer, QrToken } from '@/lib/models'
import { error, getSessionAvailability, hashToken, isExpired, json, requireDb, toTimestamp } from '@/lib/attendance-api'
export async function POST(request: Request) { const unavailable = await requireDb(); if (unavailable) return unavailable; const { token } = await request.json(); if (typeof token !== 'string' || !token.trim()) return error('Invalid attendance link. Please scan the QR code provided by your instructor.', 400); const qr = await QrToken.findOne({ tokenHash: hashToken(token), revokedAt: null }).lean(); if (!qr) return error('Invalid QR code. Please scan the latest QR code.', 404);   const now = new Date();
  const qrExpiry = toTimestamp(qr.expiresAt)
  if (isExpired(qr.expiresAt, now)) {
    console.info('[attendance] QR validation rejected', { reason: 'QR_EXPIRED', sessionId: String(qr.sessionId), qrExpiresAt: Number.isFinite(qrExpiry) ? new Date(qrExpiry).toISOString() : 'invalid', now: now.toISOString() })
    return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  }
  const [session, course, classroom, lecturer] = await Promise.all([AttendanceSession.findById(qr.sessionId).lean(), Course.findById(qr.courseId).lean(), Classroom.findById(qr.classroomId).lean(), Lecturer.findById(qr.lecturerId).lean()]);
  if (!session) return error('This attendance session no longer exists.', 404)
  const availability = getSessionAvailability(session, now)
  console.info('[attendance] QR validation inspected', { sessionId: String(session._id), sessionStatus: session.status, sessionAvailability: availability, qrSessionId: String(qr.sessionId), qrCourseId: String(qr.courseId), sessionCourseId: String(session.courseId), startsAt: String(session.startsAt), endsAt: String(session.endsAt), expiresAt: String(session.expiresAt), now: now.toISOString() })
  if (String(qr.courseId) !== String(session.courseId) || String(qr.lecturerId) !== String(session.lecturerId) || String(qr.classroomId) !== String(session.classroomId)) return error('This QR code does not belong to the attendance session.', 409)
  if (availability === 'INACTIVE') return error('This attendance session is inactive.', 409)
  if (availability === 'NOT_STARTED') return error('This attendance session has not started yet.', 409)
  if (availability === 'MISSING_DATE') return error('This attendance session has invalid timing data.', 503)
  if (availability === 'EXPIRED') return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  return json({ valid: true, sessionId: session._id, course: { code: course?.code, name: course?.name }, lecturer: { name: lecturer?.fullName }, classroom: { name: classroom?.name, campus: classroom?.campus }, expiresAt: qr.expiresAt }) }
