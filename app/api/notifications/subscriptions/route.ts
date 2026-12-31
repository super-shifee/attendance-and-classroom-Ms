import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql, isUniqueViolation } from '@/lib/db'
import { z } from 'zod'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const subscriptionIdSchema = z.string().trim().regex(/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i, 'Enter a valid OneSignal push subscription UUID.')

// A student can only link or unlink their own browser push subscription.
export async function PUT(request: Request) {
  const guard = await requireApiActor(['STUDENT'])
  if (isDenied(guard)) return guard
  if (!guard.student) return error('No student record is linked to this account.', 403)
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = z.object({ subscriptionId: subscriptionIdSchema }).safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid push subscription mapping.')

  const sql = getSql()
  try {
    const [mapping] = await sql`insert into public.student_push_subscriptions (student_id, subscription_id, linked_at)
      values (${guard.student.id}, ${parsed.data.subscriptionId}, now())
      on conflict (student_id) do update set subscription_id = excluded.subscription_id, linked_at = now()
      returning student_id, subscription_id`
    return json({ mapping: { studentId: mapping.student_id, subscriptionId: mapping.subscription_id } })
  } catch (cause) {
    if (isUniqueViolation(cause)) return error('That browser subscription is already linked to another student account.', 409)
    console.error('[notifications] subscription mapping failed', cause instanceof Error ? cause.message : cause)
    return error('The push subscription could not be linked.', 500)
  }
}

export async function DELETE() {
  const guard = await requireApiActor(['STUDENT'])
  if (isDenied(guard)) return guard
  if (!guard.student) return error('No student record is linked to this account.', 403)
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const sql = getSql()
  await sql`delete from public.student_push_subscriptions where student_id = ${guard.student.id}`
  return json({ removed: true })
}
