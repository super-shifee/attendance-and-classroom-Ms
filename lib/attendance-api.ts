import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { AttendanceRecord, AttendanceSession, Classroom, Course, Lecturer, QrToken, Student, connectDb, getMongoConfigError } from '@/lib/models'
import { z } from 'zod'

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status })
export const error = (message: string, status = 400) => json({ error: message }, status)
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const isExpired = (value: unknown, now = new Date()) => {
  const timestamp = value instanceof Date ? value.getTime() : new Date(String(value)).getTime()
  return !Number.isFinite(timestamp) || now.getTime() > timestamp
}
export const distanceMeters = (aLat: number, aLng: number, bLat: number, bLng: number) => { const r = 6371000; const p = Math.PI / 180; const a = 0.5 - Math.cos((bLat-aLat)*p)/2 + Math.cos(aLat*p)*Math.cos(bLat*p)*(1-Math.cos((bLng-aLng)*p))/2; return 2*r*Math.asin(Math.sqrt(a)) }
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Identifier must be a 24-character MongoDB ObjectId')
export const sessionIdSchema = objectIdSchema
export async function requireDb() {
  const configError = getMongoConfigError()
  if (configError) return error('Database is not configured. Add MONGODB_URI to the server environment.', 503)
  try { await connectDb(); return null } catch (cause) {
    console.error('[attendance] MongoDB connection failed', cause instanceof Error ? cause.message : cause)
    return error('Database connection failed. Check MongoDB credentials, permissions, and network access.', 503)
  }
}
export function lecturerId(request: Request) { return request.headers.get('x-lecturer-id') }

export async function createQr(session: any) { const token = randomBytes(32).toString('base64url'); await QrToken.create({ tokenHash: hashToken(token), sessionId: session._id, courseId: session.courseId, lecturerId: session.lecturerId, classroomId: session.classroomId, expiresAt: session.expiresAt }); return token }

export const createSessionSchema = z.object({ courseId: sessionIdSchema, lecturerId: sessionIdSchema, classroomId: sessionIdSchema, startsAt: z.coerce.date(), endsAt: z.coerce.date(), expiresAt: z.coerce.date(), gracePeriodMinutes: z.number().int().min(0).max(60).default(10) }).refine(v => v.endsAt > v.startsAt && v.expiresAt <= v.endsAt, { message: 'Session times are invalid' })
const tokenSchema = z.string().trim().min(1, 'Attendance link is missing. Please scan the QR code again.').max(200, 'Attendance link is invalid.')
const fullNameSchema = z.string().trim().min(2, 'Enter your full name.').max(120, 'Full name is too long.')
const ugrSchema = z.string().trim().min(3, 'Enter your university registration number.').max(40, 'Registration number is too long.').regex(/^[A-Za-z0-9][A-Za-z0-9\s\/-]*$/, 'Registration number may contain letters, numbers, spaces, slashes, and hyphens.')

export const submitSchema = z.object({ token: tokenSchema, fullName: fullNameSchema, ugr: ugrSchema, deviceInfo: z.string().max(300).optional() })
export const studentVerificationSchema = z.object({ token: tokenSchema, fullName: fullNameSchema, ugr: ugrSchema })

const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const normalizeUgr = (value: string) => value.trim().toLocaleUpperCase().replace(/[\s\/_-]+/g, '')

export { normalizeName, normalizeUgr }

export async function submitAttendance(input: z.infer<typeof submitSchema>, request: Request) {
  const debug = (stage: string, details: Record<string, unknown> = {}) => console.info('[attendance] validation', { stage, database: 'configured', collection: 'students', ...details })
  debug('request received', { ugr: normalizeUgr(input.ugr), nameLength: input.fullName.trim().length })
  const qr = await QrToken.findOne({ tokenHash: hashToken(input.token), revokedAt: null }).lean(); if (!qr) { debug('qr not found'); return error('Invalid QR token', 401) }
  const now = new Date(); if (isExpired(qr.expiresAt, now)) { debug('qr expired', { expiresAt: qr.expiresAt, now }); return error('This attendance QR code has expired. Please scan the latest QR code.', 410) }
  const session = await AttendanceSession.findOne({ _id: qr.sessionId, status: 'OPEN' }).lean(); if (!session) { debug('session unavailable', { sessionId: String(qr.sessionId), found: false }); return error('Invalid QR code. Please scan the latest QR code.', 404) }
  if (isExpired(session.expiresAt, now) || isExpired(session.endsAt, now) || now < new Date(session.startsAt)) { debug('session expired or unavailable', { sessionId: String(session._id), expiresAt: session.expiresAt, endsAt: session.endsAt, now }); return error('This attendance QR code has expired. Please scan the latest QR code.', 410) }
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
