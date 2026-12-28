import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getDbConfigError, getSql, isUniqueViolation } from '@/lib/db'
import { mapAttendanceRecord, mapSession } from '@/lib/rows'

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
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Identifier must be a 24-character database identifier')
export const sessionIdSchema = objectIdSchema
export async function requireDb() {
  const configError = getDbConfigError()
  if (configError) return error('Database is not configured. Add POSTGRES_URL to the server environment.', 503)
  try { const sql = getSql(); await sql`select 1`; return null } catch (cause) {
    console.error('[attendance] PostgreSQL connection failed', cause instanceof Error ? cause.message : cause)
    return error('Database connection failed. Check the database credentials, permissions, and network access.', 503)
  }
}

export async function createQr(session: any) {
  const token = randomBytes(32).toString('base64url')
  const sql = getSql()
  await sql`insert into public.qr_tokens (token_hash, session_id, course_id, lecturer_id, classroom_id, expires_at)
    values (${hashToken(token)}, ${session._id}, ${session.courseId}, ${session.lecturerId}, ${session.classroomId}, ${new Date(session.expiresAt)})`
  return token
}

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
  const sql = getSql()
  const debug = (stage: string, details: Record<string, unknown> = {}) => console.info('[attendance] validation', { stage, database: 'configured', table: 'students', ...details })
  debug('request received', { ugr: normalizeUgr(input.ugr), nameLength: input.fullName.trim().length })
  const [qr] = await sql`select id, session_id, course_id, lecturer_id, classroom_id, expires_at from public.qr_tokens where token_hash = ${hashToken(input.token)} and revoked_at is null limit 1`
  if (!qr) { debug('qr not found'); return error('Invalid QR token', 401) }
  const now = new Date()
  if (isExpired(qr.expires_at, now)) { debug('qr expired', { reason: 'QR_EXPIRED', sessionId: String(qr.session_id), expiresAt: qr.expires_at, now: now.toISOString() }); return error('This attendance QR code has expired. Please scan the latest QR code.', 410) }
  const [sessionRow] = await sql`select * from public.attendance_sessions where id = ${qr.session_id} limit 1`
  if (!sessionRow) { debug('session unavailable', { reason: 'SESSION_MISSING', sessionId: String(qr.session_id) }); return error('This attendance session no longer exists.', 404) }
  const session = mapSession(sessionRow)
  const availability = getSessionAvailability(session, now)
  debug('session inspected', { sessionId: String(session._id), sessionStatus: session.status, availability, qrSessionId: String(qr.session_id), startsAt: String(session.startsAt), endsAt: String(session.endsAt), expiresAt: String(session.expiresAt), now: now.toISOString() })
  if (availability === 'INACTIVE') return error('This attendance session is inactive.', 409)
  if (availability === 'NOT_STARTED') return error('This attendance session has not started yet.', 409)
  if (availability === 'MISSING_DATE') return error('This attendance session has invalid timing data.', 503)
  if (availability === 'EXPIRED') return error('This attendance QR code has expired. Please scan the latest QR code.', 410)
  if (String(qr.course_id) !== String(session.courseId) || String(qr.lecturer_id) !== String(session.lecturerId) || String(qr.classroom_id) !== String(session.classroomId)) return error('This QR code does not belong to the attendance session.', 409)
  const normalizedInputUgr = normalizeUgr(input.ugr)
  const [studentRows, [course], [lecturer], [classroom]] = await Promise.all([
    sql`select id, full_name, ugr from public.students`,
    sql`select id, code, name from public.courses where id = ${session.courseId} limit 1`,
    sql`select id, full_name from public.lecturers where id = ${session.lecturerId} limit 1`,
    sql`select id, name, campus from public.classrooms where id = ${session.classroomId} limit 1`,
  ])
  const matchingStudents = studentRows.filter((candidate: any) => normalizeUgr(String(candidate.ugr)) === normalizedInputUgr)
  debug('student lookup', { matchingCount: matchingStudents.length, courseFound: Boolean(course), sessionCourseId: String(session.courseId), tokenCourseMatchesSession: String(qr.course_id) === String(session.courseId) })
  if (matchingStudents.length > 1) { debug('duplicate registration number'); return error('Multiple student records use this registration number. Contact an administrator.', 409) }
  const student = matchingStudents[0]
  if (!student) { debug('student not found', { ugrLength: normalizedInputUgr.length }); return error('No student was found with that registration number. Use your official UGR or contact the administrator.', 404) }
  if (normalizeName(String(student.full_name)) !== normalizeName(input.fullName)) { debug('name mismatch', { studentId: String(student.id) }); return error('The name does not match the registration number.', 403) }
  if (!course || !lecturer || !classroom) { debug('related record missing', { course: Boolean(course), lecturer: Boolean(lecturer), classroom: Boolean(classroom) }); return error('Attendance session data is incomplete.', 503) }
  const [enrollment] = await sql`select 1 as enrolled from public.course_enrollments where course_id = ${course.id} and student_id = ${student.id} limit 1`
  const enrolled = Boolean(enrollment)
  debug('enrollment check', { studentId: String(student.id), courseId: String(course.id), enrolled })
  if (!enrolled) return error('Student is not enrolled in this course', 403)
  const startsAt = new Date(String(session.startsAt))
  const status = now > new Date(startsAt.getTime() + session.gracePeriodMinutes * 60000) ? 'LATE' : 'PRESENT'
  try {
    const [record] = await sql`insert into public.attendance_records
      (student_id, session_id, course_id, student_full_name, ugr, course, course_code, lecturer, classroom, campus, date, check_in_time, status, face_verification_status, geolocation_verification_status, qr_verification_status, device_info, ip_address)
      values (${student.id}, ${session._id}, ${course.id}, ${student.full_name}, ${student.ugr}, ${course.name}, ${course.code}, ${lecturer.full_name}, ${classroom.name}, ${classroom.campus}, ${now}, ${now}, ${status}, 'NOT_VERIFIED', 'VERIFIED', 'VERIFIED', ${input.deviceInfo ?? null}, ${request.headers.get('x-forwarded-for')?.split(',')[0] ?? null})
      returning *`
    return json({ record: mapAttendanceRecord(record) }, 201)
  } catch (cause) {
    if (isUniqueViolation(cause)) return error('Attendance has already been recorded for this student in this session.', 409)
    throw cause
  }
}
