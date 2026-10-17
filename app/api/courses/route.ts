import { Course } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const courses = await Course.find().select('_id code name lecturerId').sort({ code: 1 }).lean()
    return json({ courses })
  } catch {
    return error('Courses could not be loaded from MongoDB.', 503)
  }
}
