import { Classroom } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const classrooms = await Classroom.find().select('_id name campus').sort({ name: 1 }).lean()
    return json({ classrooms })
  } catch {
    return error('Classrooms could not be loaded from MongoDB.', 503)
  }
}
