import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { AttendanceRecord, AttendanceSession, Classroom, Course, Lecturer, QrToken, Student, connectDb, describeMongoError, getMongoConfigError, isTransientMongoFailure } from '@/lib/models'
import { z } from 'zod'

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status })
export const error = (message: string, status = 400) => json({ error: message }, status)
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const toTimestamp = (value: unknown) => value instanceof Date ? value.getTime() : new Date(String(value)).getTime()
export const isExpired = (value: unknown, now = new Date()) => {
  const timestamp = toTimestamp(value)
  return !Number.isFinite(timestamp) || now.getTime() > timestamp
}

export type SessionAvailability = 'ACTIVE' | 'EXPIRED' | 'NOT_STARTED' | 'INACTIVE' | 'MISSING_DATE'
export function getSessionAvailability(session: any, now = new Date()): SessionAvailability {
  if (!session) return 'INACTIVE'
  const startsAt = toTimestamp(session.startsAt)
  const endsAt = toTimestamp(session.endsAt)
  const expiresAt = toTimestamp(session.expiresAt)
  if (![startsAt, endsAt, expiresAt].every(Number.isFinite)) return 'MISSING_DATE'
  if (session.status !== 'OPEN') return 'INACTIVE'
  if (now.getTime() < startsAt) return 'NOT_STARTED'
  if (now.getTime() > endsAt || now.getTime() > expiresAt) return 'EXPIRED'
  return 'ACTIVE'
}
export const distanceMeters = (aLat: number, aLng: number, bLat: number, bLng: number) => { const r = 6371000; const p = Math.PI / 180; const a = 0.5 - Math.cos((bLat-aLat)*p)/2 + Math.cos(aLat*p)*Math.cos(bLat*p)*(1-Math.cos((bLng-aLng)*p))/2; return 2*r*Math.asin(Math.sqrt(a)) }
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Identifier must be a 24-character MongoDB ObjectId')
export const sessionIdSchema = objectIdSchema
export async function requireDb() {
  const configError = getMongoConfigError()
  if (configError) {
    console.error('[mongodb] configuration error:', configError.kind)
    return json({ error: configError.kind === 'missing_configuration' ? 'Database is not configured. Add MONGODB_URI to the server environment.' : configError.message, code: configError.kind }, 503)
  }
  try { await connectDb(); return null } catch (cause) {
    const { kind, message } = describeMongoError(cause)
    console.error('[mongodb] connection failed:', kind, cause instanceof Error ? cause.name : '')
    const retryable = isTransientMongoFailure(kind)
    return NextResponse.json({ error: message, code: kind, retryable }, { status: 503, headers: retryable ? { 'Retry-After': '5' } : undefined })
  }
}

export function dbFailure(cause: unknown, fallback: string, status = 500) {
  const { kind, message } = describeMongoError(cause)
  const log = kind === 'invalid_input' ? console.warn : console.error
  log('[mongodb] operation failed:', kind, cause instanceof Error ? `${cause.name}: ${cause.message}` : cause)
  if (kind === 'invalid_input') return json({ error: message, code: kind }, 400)
  if (kind === 'unknown') return json({ error: fallback, code: kind }, status)
  // 503 + Retry-After tells clients the failure is temporary and safe to retry.
  return NextResponse.json({ error: message, code: kind, retryable: isTransientMongoFailure(kind) }, { status: 503, headers: isTransientMongoFailure(kind) ? { 'Retry-After': '5' } : undefined })
}

/**
 * Connects to MongoDB, runs the handler, and converts any thrown error into a
 * logged JSON response so a database failure is never silently swallowed or
 * surfaced as an unlogged framework 500.
 */
export async function withDb(fallback: string, handler: () => Promise<Response>) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    return await handler()
  } catch (cause) {
    if (cause instanceof SyntaxError) return error('Request body must be valid JSON.')
    return dbFailure(cause, fallback)
  }
}

export async function readJson(request: Request): Promise<{ ok: true; body: unknown } | { ok: false; response: Response }> {
  try { return { ok: true, body: await request.json() } } catch { return { ok: false, response: error('Request body must be valid JSON.') } }
}
export function lecturerId(request: Request) { return request.headers.get('x-lecturer-id') }

export async function createQr(session: any) { const token = randomBytes(32).toString('base64url'); await QrToken.create({ tokenHash: hashToken(token), sessionId: session._id, courseId: session.courseId, lecturerId: session.lecturerId, classroomId: session.classroomId, expiresAt: session.expiresAt }); return token }

export const createSessionSchema = z.object({
  courseId: sessionIdSchema,
  lecturerId: sessionIdSchema,
  classroomId: sessionIdSchema,
  durationMinutes: z.number().int().min(1).max(240),
  gracePeriodMinutes: z.number().int().min(0).max(60).default(10),
})
export const submitSchema = z.object({ token: z.string().min(20), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40), deviceInfo: z.string().max(300).optional() })

const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const normalizeUgr = (value: string) => value.trim().toLocaleUpperCase().replace(/[\s\/_-]+/g, '')

export { normalizeName, normalizeUgr }

export async function submitAttendance(input: z.infer<typeof submitSchema>, request: Request) {
  const debug = (stage: string, details: Record<string, unknown> = {}) => console.info('[attendance] validation', { stage, database: 'configured', collection: 'students', ...details })
  debug('request received', { ugr: normalizeUgr(input.ugr), nameLength: input.fullName.trim().length })
  const qr = await QrToken.findOne({ tokenHash: hashToken(input.token), revokedAt: null }).lean(); if (!qr) { debug('qr not found'); return error('Invalid QR token', 401) }
  const now = new Date(); if (isExpired(qr.expiresAt, now)) { debug('qr expired', { reason: 'QR_EXPIRED', sessionId: String(qr.sessionId), expiresAt: qr.expiresAt, now: now.toISOString() }); return error('This attendance QR code has expired. Please scan the latest QR code.', 410) }
  const session = await AttendanceSession.findById(qr.sessionId).lean(); if (!session) { debug('session unavailable', { reason: 'SESSION_MISSING', sessionId: String(qr.sessionId) }); return error('This attendance session no longer exists.', 404) }
  const availability = getSessionAvailability(session, now)
  debug('session inspected', { sessionId: String(session._id), sessionStatus: session.status, availability, qrSessionId: String(qr.sessionId), startsAt: String(session.startsAt), endsAt: String(session.endsAt), expiresAt: String(session.expiresAt), now: now.toISOString() })
  if (availability === 'INACTIVE') return error('This attendance session is inactive.', 409)
  if (availability === 'NOT_STARTED') return error('This attendance session has not started yet.', 409)
  if (availability === 'MISSING_DATE') return error('This attendance session has invalid timing data.', 503)
  if (availability === 'EXPIRED') return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  if (String(qr.courseId) !== String(session.courseId) || String(qr.lecturerId) !== String(session.lecturerId) || String(qr.classroomId) !== String(session.classroomId)) return error('This QR code does not belong to the attendance session.', 409)
  const normalizedInputUgr = normalizeUgr(input.ugr)
  const [students, course, lecturer, classroom] = await Promise.all([
    Student.find().select('_id fullName ugr').lean(),
    Course.findById(session.courseId).lean(),
    Lecturer.findById(session.lecturerId).lean(),
    Classroom.findById(session.classroomId).lean(),
  ])
  const matchingStudents = students.filter((candidate: any) => normalizeUgr(String(candidate.ugr)) === normalizedInputUgr)
  debug('student lookup', { matchingCount: matchingStudents.length, courseFound: Boolean(course), courseEnrollmentCount: course?.studentIds?.length ?? 0, sessionCourseId: String(session.courseId), tokenCourseMatchesSession: String(qr.courseId) === String(session.courseId) })
  if (matchingStudents.length > 1) { debug('duplicate registration number'); return error('Multiple student records use this registration number. Contact an administrator.', 409) }
  const student = matchingStudents[0]
  if (!student) { debug('student not found', { ugrLength: normalizedInputUgr.length }); return error('No student was found with that registration number. Use your official UGR or contact the administrator.', 404) }
  if (normalizeName(String(student.fullName)) !== normalizeName(input.fullName)) { debug('name mismatch', { studentId: String(student._id) }); return error('The name does not match the registration number.', 403) }
  if (!course || !lecturer || !classroom) { debug('related record missing', { course: Boolean(course), lecturer: Boolean(lecturer), classroom: Boolean(classroom) }); return error('Attendance session data is incomplete.', 503) }
  const enrolled = course.studentIds.some((id: any) => String(id) === String(student._id))
  debug('enrollment check', { studentId: String(student._id), courseId: String(course._id), enrolled, enrollmentCount: course.studentIds.length })
  if (!enrolled) return error('Student is not enrolled in this course', 403)
  const status = now > new Date(session.startsAt.getTime() + session.gracePeriodMinutes * 60000) ? 'LATE' : 'PRESENT'
  try { const record = await AttendanceRecord.create({ studentId: student._id, sessionId: session._id, courseId: course._id, studentFullName: student.fullName, ugr: student.ugr, course: course.name, courseCode: course.code, lecturer: lecturer.fullName, classroom: classroom.name, campus: classroom.campus, date: now, checkInTime: now, status, faceVerificationStatus: 'NOT_VERIFIED', geolocationVerificationStatus: 'VERIFIED', qrVerificationStatus: 'VERIFIED', deviceInfo: input.deviceInfo, ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0] }) ; return json({ record }, 201)   } catch (e: any) {
    if (e?.code === 11000) return error('Attendance has already been recorded for this student in this session.', 409)
    throw e
  }
}
