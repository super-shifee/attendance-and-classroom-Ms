import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql, isUniqueViolation } from '@/lib/db'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import { createInvite } from '@/lib/auth/invites'
import { requestOrigin } from '@/lib/auth/scope'
import { ROLES } from '@/lib/auth/actor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  const actor = guard
  const sql = getSql()
  const role = new URL(request.url).searchParams.get('role')
  const roleFilter = role && (ROLES as string[]).includes(role) ? role : null
  try {
    const rows = actor.user.role === 'HOD'
      ? await sql`select u.id, u.name, u.email, u.role, u.status, u.department_id, u.last_login_at, u.created_at,
            (u.password_hash is not null) as activated, d.name as department_name, d.code as department_code,
            s.id as student_id, s.ugr, l.id as lecturer_id, l.staff_id
          from public.users u
          left join public.departments d on d.id = u.department_id
          left join public.students s on s.user_id = u.id
          left join public.lecturers l on l.user_id = u.id
          where u.department_id = ${actor.departmentId} and u.role in ('STUDENT', 'LECTURER')
          order by u.role asc, u.name asc`
      : await sql`select u.id, u.name, u.email, u.role, u.status, u.department_id, u.last_login_at, u.created_at,
            (u.password_hash is not null) as activated, d.name as department_name, d.code as department_code,
            s.id as student_id, s.ugr, l.id as lecturer_id, l.staff_id
          from public.users u
          left join public.departments d on d.id = u.department_id
          left join public.students s on s.user_id = u.id
          left join public.lecturers l on l.user_id = u.id
          ${roleFilter ? sql`where u.role = ${roleFilter}` : sql``}
          order by u.role asc, u.name asc`
    return NextResponse.json({
      users: rows.map((row: any) => ({
        id: String(row.id),
        name: row.name,
        email: row.email,
        role: row.role,
        status: row.status,
        departmentId: row.department_id ?? null,
        departmentName: row.department_name ?? null,
        departmentCode: row.department_code ?? null,
        activated: Boolean(row.activated),
        lastLoginAt: row.last_login_at ? new Date(row.last_login_at).toISOString() : null,
        studentId: row.student_id ? String(row.student_id) : null,
        ugr: row.ugr ?? null,
        lecturerId: row.lecturer_id ? String(row.lecturer_id) : null,
        staffId: row.staff_id ?? null,
        createdAt: row.created_at ? new Date(row.created_at).toISOString() : null,
      })),
    })
  } catch (cause) {
    console.error('[admin] users query failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'Accounts could not be loaded.' }, { status: 503 })
  }
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email: z.string().trim().email().max(320),
  role: z.enum(['ADMIN', 'HOD']),
  departmentId: z.string().regex(/^[a-f\d]{24}$/i).optional().nullable(),
})

export async function POST(request: Request) {
  const guard = await requireApiActor(['ADMIN'])
  if (isDenied(guard)) return guard
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: 'Enter a name, a valid email, and a role.' }, { status: 400 })
  const input = parsed.data
  const email = input.email.toLowerCase()
  if (input.role === 'HOD' && !input.departmentId) return NextResponse.json({ error: 'Select the department this HOD leads.' }, { status: 400 })
  const sql = getSql()
  try {
    if (input.departmentId) {
      const [department] = await sql`select id from public.departments where id = ${input.departmentId} limit 1`
      if (!department) return NextResponse.json({ error: 'Selected department was not found.' }, { status: 404 })
    }
    const [user] = await sql`insert into public.users (name, email, role, status, department_id)
      values (${input.name}, ${email}, ${input.role}, 'ACTIVE', ${input.role === 'HOD' ? input.departmentId ?? null : null})
      returning id, name, email, role`
    const invite = await createInvite(String(user.id), guard.user.id)
    return NextResponse.json({
      user: { id: String(user.id), name: user.name, email: user.email, role: user.role },
      inviteUrl: `${requestOrigin(request)}/set-password?token=${encodeURIComponent(invite.token)}`,
      expiresAt: invite.expiresAt.toISOString(),
    }, { status: 201 })
  } catch (cause) {
    if (isUniqueViolation(cause)) {
      return NextResponse.json({ error: 'That email is already in use, or another HOD already leads that department.' }, { status: 409 })
    }
    console.error('[admin] user creation failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The account could not be created.' }, { status: 500 })
  }
}
