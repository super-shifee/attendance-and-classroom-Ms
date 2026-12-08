import { AttendanceRecord } from '@/lib/models'
import { error, json, objectIdSchema, requireDb } from '@/lib/attendance-api'
import { requireLecturer } from '@/lib/lecturer-auth'

export async function GET(request: Request) {
  const auth = await requireLecturer(request)
  if (!auth.ok) return auth.response
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const courseId = new URL(request.url).searchParams.get('courseId')
  if (!courseId) return error('courseId is required')
  const parsed = objectIdSchema.safeParse(courseId)
  if (!parsed.success) return error('courseId must be a valid identifier')

  return json({ records: await AttendanceRecord.find({ courseId: parsed.data }).sort({ checkInTime: -1 }).lean() })
}
