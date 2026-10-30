import { AttendanceRecord } from '@/lib/models'
import { error, json, objectIdSchema, withDb } from '@/lib/attendance-api'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return withDb('Course attendance could not be loaded from MongoDB.', async () => {
    const courseId = new URL(request.url).searchParams.get('courseId')
    if (!courseId) return error('courseId is required')
    if (!objectIdSchema.safeParse(courseId).success) return error('courseId must be a valid identifier.')
    return json({ records: await AttendanceRecord.find({ courseId }).sort({ checkInTime: -1 }).limit(1000).lean() })
  })
}
