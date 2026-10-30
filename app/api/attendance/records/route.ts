import { AttendanceRecord } from '@/lib/models'
import { error, json, normalizeUgr, objectIdSchema, withDb } from '@/lib/attendance-api'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  return withDb('Attendance records could not be loaded from MongoDB.', async () => {
    const url = new URL(request.url)
    const requestedLimit = Number(url.searchParams.get('limit') ?? 100)
    const limit = Number.isFinite(requestedLimit) ? Math.min(Math.max(Math.trunc(requestedLimit), 1), 500) : 100
    const query: Record<string, string> = {}
    for (const field of ['sessionId', 'courseId'] as const) {
      const value = url.searchParams.get(field)?.trim()
      if (!value) continue
      if (!objectIdSchema.safeParse(value).success) return error(`${field} must be a valid identifier.`)
      query[field] = value
    }
    const ugr = url.searchParams.get('ugr')?.trim()
    if (ugr) {
      if (ugr.length > 40) return error('ugr is too long.')
      query.ugr = normalizeUgr(ugr)
    }
    const records = await AttendanceRecord.find(query).sort({ checkInTime: -1 }).limit(limit).lean()
    return json({ records: records.map((record: any) => ({ ...record, _id: String(record._id), studentId: String(record.studentId), sessionId: String(record.sessionId), courseId: String(record.courseId) })) })
  })
}
