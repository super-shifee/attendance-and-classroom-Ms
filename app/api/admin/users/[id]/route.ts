import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql, isUniqueViolation } from '@/lib/db'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const patchSchema = z.object({
  role: z.enum(['STUDENT', 'LECTURER', 'HOD', 'ADMIN']).optional(),
  status: z.enum(['ACTIVE', 'DISABLED']).optional(),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
})

export async function PATCH(request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiActor(['ADMIN'])
  if (isDenied(guard)) return guard
  const { id } = await context.params
  if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ error: 'Invalid account id.' }, { status: 400 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = patchSchema.safeParse(body)
  if (!parsed.success || (!parsed.data.role && !parsed.data.status && parsed.data.departmentId === undefined)) {
    return NextResponse.json({ error: 'Provide a role, status, or department to update.' }, { status: 400 })
  }
  const input = parsed.data
  const sql = getSql()
  try {
    const result = await sql.begin(async (tx) => {
      await tx`select pg_advisory_xact_lock(hashtext('attendly_account_changes'))`
      const [target] = await tx`select id, role, status, department_id from public.users where id = ${id} limit 1`
      if (!target) return { error: 'Account was not found.', status: 404 }

      if (id === guard.user.id) {
        if (input.status === 'DISABLED') return { error: 'You cannot disable your own account.', status: 400 }
        if (input.role && input.role !== 'ADMIN') return { error: 'You cannot change your own role.', status: 400 }
      }

      const nextRole = input.role ?? target.role
      const nextStatus = input.status ?? target.status
      const nextDepartment = input.departmentId === undefined ? target.department_id : input.departmentId

      if (nextRole === 'HOD' && !nextDepartment) return { error: 'An HOD account needs a department.', status: 400 }
      if (nextRole === 'STUDENT' && target.role !== 'STUDENT') return { error: 'A student role needs a student record; create the student from the Students page instead.', status: 400 }
      if (nextRole === 'LECTURER' && target.role !== 'LECTURER') return { error: 'A lecturer role needs a lecturer record; create the lecturer from the Lecturers page instead.', status: 400 }

      if (target.role === 'ADMIN' && (nextRole !== 'ADMIN' || nextStatus !== 'ACTIVE')) {
        const [{ count }] = await tx`select count(*)::int as count from public.users where role = 'ADMIN' and status = 'ACTIVE' and id <> ${id}`
        if (count < 1) return { error: 'At least one active administrator must remain.', status: 400 }
      }

      const [updated] = await tx`update public.users set role = ${nextRole}, status = ${nextStatus},
          department_id = ${nextRole === 'ADMIN' ? null : nextDepartment}, updated_at = now()
        where id = ${id} returning id, name, email, role, status, department_id`
      if (nextStatus === 'DISABLED') {
        await tx`update public.auth_sessions set revoked_at = now() where user_id = ${id} and revoked_at is null`
      }
      return { user: updated }
    })
    if ('error' in result) return NextResponse.json({ error: result.error }, { status: result.status })
    const user = result.user
    return NextResponse.json({ user: { id: String(user.id), name: user.name, email: user.email, role: user.role, status: user.status, departmentId: user.department_id ?? null } })
  } catch (cause) {
    if (isUniqueViolation(cause)) return NextResponse.json({ error: 'Another HOD already leads that department.' }, { status: 409 })
    console.error('[admin] account update failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The account could not be updated.' }, { status: 500 })
  }
}
