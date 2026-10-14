import { createHash, randomBytes } from 'node:crypto'
import { NextResponse } from 'next/server'
import { AttendanceRecord, AttendanceSession, Classroom, Course, Lecturer, QrToken, Student, connectDb } from '@/lib/models'
import { z } from 'zod'

export const json = (data: unknown, status = 200) => NextResponse.json(data, { status })
export const error = (message: string, status = 400) => json({ error: message }, status)
export const hashToken = (token: string) => createHash('sha256').update(token).digest('hex')
export const distanceMeters = (aLat: number, aLng: number, bLat: number, bLng: number) => { const r = 6371000; const p = Math.PI / 180; const a = 0.5 - Math.cos((bLat-aLat)*p)/2 + Math.cos(aLat*p)*Math.cos(bLat*p)*(1-Math.cos((bLng-aLng)*p))/2; return 2*r*Math.asin(Math.sqrt(a)) }
export const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, 'Identifier must be a 24-character MongoDB ObjectId')
export const sessionIdSchema = objectIdSchema
export async function requireDb() { try { await connectDb(); return null } catch { return error('Database connection is unavailable. Configure MONGODB_URI.', 503) } }
export function lecturerId(request: Request) { return request.headers.get('x-lecturer-id') }

export async function createQr(session: any) { const token = randomBytes(32).toString('base64url'); await QrToken.create({ tokenHash: hashToken(token), sessionId: session._id, courseId: session.courseId, lecturerId: session.lecturerId, classroomId: session.classroomId, expiresAt: session.expiresAt }); return token }

export const createSessionSchema = z.object({ courseId: sessionIdSchema, lecturerId: sessionIdSchema, classroomId: sessionIdSchema, startsAt: z.coerce.date(), endsAt: z.coerce.date(), expiresAt: z.coerce.date(), gracePeriodMinutes: z.number().int().min(0).max(60).default(10) }).refine(v => v.endsAt > v.startsAt && v.expiresAt <= v.endsAt, { message: 'Session times are invalid' })
export const submitSchema = z.object({ token: z.string().min(20), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40), deviceInfo: z.string().max(300).optional(), faceVerified: z.boolean() })

const normalizeName = (value: string) => value.trim().replace(/\s+/g, ' ').toLocaleLowerCase()
const normalizeUgr = (value: string) => value.toLocaleUpperCase().replace(/[\s\/_-]+/g, '')

export { normalizeName, normalizeUgr }

export async function submitAttendance(input: z.infer<typeof submitSchema>, request: Request) {
  if (!input.faceVerified) return error('Face verification is required before attendance can be submitted.', 403)
  const qr = await QrToken.findOne({ tokenHash: hashToken(input.token), revokedAt: null }).lean(); if (!qr) return error('Invalid QR token', 401)
  const now = new Date(); if (qr.expiresAt <= now) return error('QR token expired', 410)
  const session = await AttendanceSession.findOne({ _id: qr.sessionId, status: 'OPEN' }).lean(); if (!session || now < session.startsAt || now > session.endsAt) return error('Attendance session is closed or unavailable', 410)
  const [students, course, lecturer, classroom] = await Promise.all([Student.find({}).select('fullName ugr').lean(), Course.findById(qr.courseId).lean(), Lecturer.findById(qr.lecturerId).lean(), Classroom.findById(qr.classroomId).lean()])
  const matchingStudents = students.filter((candidate: any) => normalizeUgr(candidate.ugr) === normalizeUgr(input.ugr))
  if (matchingStudents.length > 1) return error('Multiple student records use this registration number. Contact an administrator.', 409)
  const student = matchingStudents[0]
  if (!student) return error('No student was found with that registration number.', 403)
  if (normalizeName(student.fullName) !== normalizeName(input.fullName)) return error('The name does not match the registration number.', 403)
  if (!course || !lecturer || !classroom || !course.studentIds.some((id: any) => String(id) === String(student._id))) return error('Student is not enrolled in this course', 403)
  const status = now > new Date(session.startsAt.getTime() + session.gracePeriodMinutes * 60000) ? 'LATE' : 'PRESENT'
  try { const record = await AttendanceRecord.create({ studentId: student._id, sessionId: session._id, courseId: course._id, studentFullName: student.fullName, ugr: student.ugr, course: course.name, courseCode: course.code, lecturer: lecturer.fullName, classroom: classroom.name, campus: classroom.campus, date: now, checkInTime: now, status, faceVerificationStatus: 'NOT_VERIFIED', geolocationVerificationStatus: 'VERIFIED', qrVerificationStatus: 'VERIFIED', deviceInfo: input.deviceInfo, ipAddress: request.headers.get('x-forwarded-for')?.split(',')[0] }) ; return json({ record }, 201) } catch (e: any) { if (e?.code === 11000) return error('Attendance already recorded for this session', 409); throw e }
}
