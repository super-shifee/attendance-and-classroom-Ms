import { error, json, sessionIdSchema, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapSession } from '@/lib/rows'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  const guard = await requireApiActor(['LECTURER', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = sessionIdSchema.safeParse(body?.sessionId)
  if (!parsed.success) return error('A valid sessionId is required.')
  const sql = getSql()
  const [target] = await sql`select s.id, c.lecturer_id
    from public.attendance_sessions s join public.courses c on c.id = s.course_id
    where s.id = ${parsed.data} limit 1`
  if (!target) return error('Session not found', 404)
  if (actor.user.role === 'LECTURER' && (!actor.lecturer || String(target.lecturer_id) !== String(actor.lecturer.id))) {
    return error('You can only close sessions for your own courses.', 403)
  }
  const [row] = await sql`update public.attendance_sessions set status = 'CLOSED', closed_at = now(), updated_at = now()
    where id = ${parsed.data} and status = 'OPEN' returning *`
  if (!row) return error('Open session not found', 404)
  return json({ session: mapSession(row) })
}
