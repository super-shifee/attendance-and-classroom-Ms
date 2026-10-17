import { Lecturer } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const lecturers = await Lecturer.find().select('_id fullName staffId campus').sort({ fullName: 1 }).lean()
    return json({ lecturers })
  } catch {
    return error('Lecturers could not be loaded from MongoDB.', 503)
  }
}
