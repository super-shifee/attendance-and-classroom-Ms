import { AttendanceSession, Classroom, Course, Lecturer } from '@/lib/models'
import { createSessionSchema, error, json, lecturerId, requireDb } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const body = await request.json().catch(() => ({}))
  let input = body
  if (!body.courseId || !body.lecturerId || !body.classroomId) {
    const ownerId = lecturerId(request)
    const lecturer = ownerId ? await Lecturer.findById(ownerId).lean() : await Lecturer.findOne().sort({ createdAt: 1 }).lean()
    const course = lecturer ? await Course.findOne({ lecturerId: lecturer._id }).sort({ createdAt: 1 }).lean() : await Course.findOne().sort({ createdAt: 1 }).lean()
    const classroom = await Classroom.findOne().sort({ createdAt: 1 }).lean()
    if (!lecturer || !course || !classroom) return error('A lecturer, course, and classroom are required before creating a session', 409)
    const now = new Date()
    input = { courseId: String(course._id), lecturerId: String(lecturer._id), classroomId: String(classroom._id), startsAt: now.toISOString(), endsAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(), expiresAt: new Date(now.getTime() + 10 * 60 * 1000).toISOString(), gracePeriodMinutes: 10 }
  }
  const parsed = createSessionSchema.safeParse(input)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid request')
  const ownerId = lecturerId(request)
  if (ownerId && ownerId !== parsed.data.lecturerId) return error('Unauthorized', 403)
  const now = new Date()
  const expiresAt = new Date(now.getTime() + 10 * 60 * 1000)
  const existing = await AttendanceSession.findOne({ lecturerId: parsed.data.lecturerId, courseId: parsed.data.courseId, status: 'ACTIVE', expiresAt: { $gt: now } }).lean()
  if (existing) return json({ session: existing, alreadyActive: true })
  const session = await AttendanceSession.create({ ...parsed.data, startsAt: now, expiresAt, endsAt: expiresAt, status: 'ACTIVE' })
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
  return json({ sessions })
}
