import { NextResponse } from 'next/server'
import { getSql } from '@/lib/db'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import { canStaffManageCourse } from '@/lib/auth/scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function DELETE(_request: Request, context: { params: Promise<{ id: string }> }) {
  const guard = await requireApiActor(['HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  const { id } = await context.params
  if (!/^[a-f\d]{24}$/i.test(id)) return NextResponse.json({ error: 'Invalid timetable entry id.' }, { status: 400 })
  const sql = getSql()
  try {
    const [entry] = await sql`select t.id, c.lecturer_id, c.department_id
      from public.timetable_entries t join public.courses c on c.id = t.course_id
      where t.id = ${id} limit 1`
    if (!entry) return NextResponse.json({ error: 'Timetable entry not found.' }, { status: 404 })
    if (!canStaffManageCourse(actor, { lecturer_id: entry.lecturer_id, department_id: entry.department_id ?? null })) {
      return NextResponse.json({ error: 'You can only change the timetable of courses in your department.' }, { status: 403 })
    }
    await sql`delete from public.timetable_entries where id = ${id}`
    return NextResponse.json({ deleted: true })
  } catch (cause) {
    console.error('[timetable] delete failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The timetable slot could not be removed.' }, { status: 500 })
  }
}
