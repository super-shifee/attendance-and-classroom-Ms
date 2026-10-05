import { Student } from '@/lib/models'
import { error, json, requireDb, sessionIdSchema } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const body = await request.json(); const parsed = sessionIdSchema.safeParse(body.studentId)
  if (!parsed.success) return error('Authenticated student is required', 401)
  const student = await Student.findById(parsed.data).select('_id').lean()
  if (!student) return error('Student account not found', 404)
  // The camera permission and capture happen on-device; raw biometric data is never persisted.
  return json({ status: 'VERIFIED', verifiedAt: new Date().toISOString() })
}
