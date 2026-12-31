import { submitAttendance, submitSchema, error, requireDb } from '@/lib/attendance-api'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = await requireApiActor(['STUDENT'])
  if (isDenied(guard)) return guard
  if (!guard.student) return error('No student record is linked to this account. Contact your administrator.', 403)
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    const body = await request.json()
    const parsed = submitSchema.safeParse(body)
    if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid attendance request')
    return await submitAttendance(parsed.data, request, { id: guard.student.id })
  } catch (cause: any) {
    if (cause instanceof SyntaxError) return error('Invalid JSON request.', 400)
    console.error('[attendance] submit failed', cause instanceof Error ? cause.message : cause)
    return error('Unable to record attendance. The database record was not saved.', 500)
  }
}
