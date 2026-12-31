import { NextResponse } from 'next/server'
import { getSql } from '@/lib/db'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import { createInvite } from '@/lib/auth/invites'
import { requestOrigin } from '@/lib/auth/scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

/**
 * Issues a single-use 24h link so a user can set (or reset) their own password.
 * ADMIN may invite anyone. HOD may invite students and lecturers in their own department.
 */
export async function POST(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  const { id } = await context.params
  if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ error: 'Invalid account id.' }, { status: 400 })
  const sql = getSql()
  try {
    const [target] = await sql`select u.id, u.role, u.status, u.department_id,
        coalesce(s.department_id, l.department_id, u.department_id) as scope_department
      from public.users u
      left join public.students s on s.user_id = u.id
      left join public.lecturers l on l.user_id = u.id
      where u.id = ${id} limit 1`
    if (!target) return NextResponse.json({ error: 'Account was not found.' }, { status: 404 })
    if (guard.user.role === 'HOD') {
      if (!['STUDENT', 'LECTURER'].includes(target.role) || !guard.departmentId || target.scope_department !== guard.departmentId) {
        return NextResponse.json({ error: 'You can only invite students and lecturers in your department.' }, { status: 403 })
      }
    }
    if (target.status !== 'ACTIVE') return NextResponse.json({ error: 'Enable the account before sending an invite.' }, { status: 409 })
    const invite = await createInvite(String(target.id), guard.user.id)
    return NextResponse.json({
      inviteUrl: `${requestOrigin(request)}/set-password?token=${encodeURIComponent(invite.token)}`,
      expiresAt: invite.expiresAt.toISOString(),
    })
  } catch (cause) {
    console.error('[admin] invite failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The invite link could not be created.' }, { status: 500 })
  }
}
