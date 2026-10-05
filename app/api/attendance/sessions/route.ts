import { AttendanceSession, connectDb } from '@/lib/models'
import { createSessionSchema, error, json, lecturerId, requireDb } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const body = await request.json()
  const parsed = createSessionSchema.safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid request')
  const ownerId = lecturerId(request)
  if (ownerId && ownerId !== parsed.data.lecturerId) return error('Unauthorized', 403)
  const now = new Date()
  const expiresAt = parsed.data.expiresAt > now ? parsed.data.expiresAt : new Date(now.getTime() + 10 * 60 * 1000)
  const existing = await AttendanceSession.findOne({ lecturerId: parsed.data.lecturerId, courseId: parsed.data.courseId, status: 'ACTIVE', expiresAt: { $gt: now } }).lean()
  if (existing) return json({ session: existing, alreadyActive: true })
  const session = await AttendanceSession.create({ ...parsed.data, startsAt: now, expiresAt, endsAt: expiresAt, status: 'ACTIVE' })
  return json({ session }, 201)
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
