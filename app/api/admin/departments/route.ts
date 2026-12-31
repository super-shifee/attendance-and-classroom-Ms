import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql, isUniqueViolation } from '@/lib/db'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  const sql = getSql()
  const rows = await sql`select d.id, d.name, d.code,
      (select count(*)::int from public.students s where s.department_id = d.id) as students,
      (select count(*)::int from public.lecturers l where l.department_id = d.id) as lecturers,
      (select count(*)::int from public.courses c where c.department_id = d.id) as courses,
      (select u.name from public.users u where u.department_id = d.id and u.role = 'HOD' limit 1) as hod_name
    from public.departments d order by d.name asc`
  return NextResponse.json({
    departments: rows.map((row: any) => ({
      id: String(row.id), name: row.name, code: row.code,
      students: row.students, lecturers: row.lecturers, courses: row.courses, hodName: row.hod_name ?? null,
    })),
  })
}

const createSchema = z.object({
  name: z.string().trim().min(2).max(120),
  code: z.string().trim().min(2).max(12).regex(/^[A-Za-z0-9-]+$/, 'Code may use letters, digits, and hyphens only.'),
})

export async function POST(request: Request) {
  const guard = await requireApiActor(['ADMIN'])
  if (isDenied(guard)) return guard
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Enter a department name and code.' }, { status: 400 })
  const sql = getSql()
  try {
    const [row] = await sql`insert into public.departments (name, code) values (${parsed.data.name}, ${parsed.data.code.toUpperCase()})
      returning id, name, code`
    return NextResponse.json({ department: { id: String(row.id), name: row.name, code: row.code } }, { status: 201 })
  } catch (cause) {
    if (isUniqueViolation(cause)) return NextResponse.json({ error: 'A department with that name or code already exists.' }, { status: 409 })
    return NextResponse.json({ error: 'The department could not be created.' }, { status: 500 })
  }
}
