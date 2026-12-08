import { AttendanceSession } from '@/lib/models'
import { error, json, requireDb, sessionIdSchema } from '@/lib/attendance-api'
import { requireLecturer } from '@/lib/lecturer-auth'

export async function POST(request: Request) {
  const auth = await requireLecturer(request)
  if (!auth.ok) return auth.response
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return error('Request body must be valid JSON.')
  }
  const parsed = sessionIdSchema.safeParse((body as { sessionId?: unknown } | null)?.sessionId)
  if (!parsed.success) return error('Invalid sessionId')

  const session = await AttendanceSession.findOneAndUpdate(
    { _id: parsed.data, status: 'OPEN', lecturerId: auth.lecturer._id },
    { status: 'CLOSED', closedAt: new Date() },
    { new: true },
  )
  if (!session) return error('Open session not found', 404)
  return json({ session })
}
