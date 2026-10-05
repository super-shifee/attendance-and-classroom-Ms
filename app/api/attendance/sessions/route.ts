import { AttendanceSession, Classroom, Course, Lecturer } from '@/lib/models'
import { createSessionSchema, error, json, lecturerId, requireDb } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const ownerId = lecturerId(request)
  if (!ownerId) return error('Authentication required', 401)
  const lecturer = await Lecturer.findById(ownerId).lean()
  if (!lecturer) return error('Authenticated user is not a lecturer', 403)
  const body = await request.json().catch(() => ({}))
  const durationMinutes = Number(body.durationMinutes ?? 10)
  if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 180) return error('Session duration must be between 1 and 180 minutes')
  const courseId = String(body.courseId ?? '')
  const classroomId = String(body.classroomId ?? '')
  if (!courseId || !classroomId) return error('Course and classroom are required')
  const [course, classroom] = await Promise.all([Course.findOne({ _id: courseId, lecturerId: ownerId }).lean(), Classroom.findById(classroomId).lean()])
  if (!course) return error('Selected course is not assigned to this lecturer', 403)
  if (!classroom) return error('Selected classroom is invalid', 400)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + durationMinutes * 60 * 1000)
  const existing = await AttendanceSession.findOne({ lecturerId: ownerId, status: 'ACTIVE', expiresAt: { $gt: now } }).lean()
  if (existing) return json({ session: existing, alreadyActive: true })
  const session = await AttendanceSession.create({ courseId: course._id, lecturerId: ownerId, classroomId: classroom._id, startsAt: now, expiresAt, endsAt: expiresAt, gracePeriodMinutes: 10, status: 'ACTIVE' })
  return json({ session: { ...session.toObject(), _id: String(session._id) }, alreadyActive: false }, 201)
}

export async function GET(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const now = new Date()
  await AttendanceSession.updateMany({ status: 'OPEN', expiresAt: { $gt: now } }, { $set: { status: 'ACTIVE' } })
  await AttendanceSession.updateMany({ status: { $in: ['OPEN', 'ACTIVE'] }, expiresAt: { $lte: now } }, { $set: { status: 'EXPIRED' } })
  const ownerId = lecturerId(request)
  const query: Record<string, unknown> = { status: 'ACTIVE', expiresAt: { $gt: now } }
  if (ownerId) query.lecturerId = ownerId
  const sessions = await AttendanceSession.find(query).sort({ startsAt: 1 }).limit(50).lean()
  const lecturer = ownerId ? await Lecturer.findById(ownerId).lean() : null
  const [courses, classrooms] = ownerId ? await Promise.all([Course.find({ lecturerId: ownerId }).sort({ code: 1 }).lean(), Classroom.find({ campus: lecturer?.campus }).sort({ name: 1 }).lean()]) : [[], []]
  return json({ sessions, lecturer: lecturer ? { id: String(lecturer._id), name: lecturer.fullName } : null, courses, classrooms })
}
