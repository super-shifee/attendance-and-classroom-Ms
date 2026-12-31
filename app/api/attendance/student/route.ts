import { error, hashToken, json, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { z } from 'zod'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

// Pre-flight check used by the check-in page: verifies the scanned link is live
// and that the signed-in student is enrolled. Identity comes from the session.
const schema = z.object({ token: z.string().min(20) })

export async function POST(request: Request) {
  const guard = await requireApiActor(['STUDENT'])
  if (isDenied(guard)) return guard
  if (!guard.student) return error('No student record is linked to this account.', 403)
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Invalid request.') }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return error('Invalid attendance link')
  const sql = getSql()
  const [qr] = await sql`select id, course_id, expires_at from public.qr_tokens where token_hash = ${hashToken(parsed.data.token)} and revoked_at is null limit 1`
  if (!qr || new Date(qr.expires_at) <= new Date()) return error('Invalid or expired attendance session', 410)
  const [course] = await sql`select id from public.courses where id = ${qr.course_id} and exists (
      select 1 from public.course_enrollments e where e.course_id = public.courses.id and e.student_id = ${guard.student.id}
    ) limit 1`
  if (!course) return error('You are not enrolled in this course.', 403)
  return json({ verified: true, studentId: guard.student.id, fullName: guard.student.fullName, ugr: guard.student.ugr })
}
