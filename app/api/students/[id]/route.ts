import { NextResponse } from 'next/server'
import { getSql, isUniqueViolation } from '@/lib/db'
import { iso } from '@/lib/rows'
import { studentInput } from '../route'
import { isDenied, requireApiActor } from '@/lib/auth/guards'

const isObjectId = (value: string) => /^[a-f\d]{24}$/i.test(value)

async function loadStudentScope(sql: any, id: string) {
  const [student] = await sql`select id, department_id, user_id from public.students where id = ${id} limit 1`
  return student
}

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  try {
    const { id } = await params
    if (!isObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 })
    const parsed = studentInput.safeParse(await request.json())
    if (!parsed.success) return NextResponse.json({ error: 'Enter all student information and select at least one course.' }, { status: 400 })
    const input = parsed.data
    const sql = getSql()
    const existing = await loadStudentScope(sql, id)
    if (!existing) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    if (guard.user.role === 'HOD' && existing.department_id !== guard.departmentId) {
      return NextResponse.json({ error: 'This student belongs to another department.' }, { status: 403 })
    }
    const deptId = guard.user.role === 'HOD' ? guard.departmentId : input.departmentId ?? existing.department_id
    if (!deptId) return NextResponse.json({ error: 'Select a department for this student.' }, { status: 400 })
    const [dept] = await sql`select id, name from public.departments where id = ${deptId} limit 1`
    if (!dept) return NextResponse.json({ error: 'Department was not found.' }, { status: 400 })
    const result = await sql.begin(async (tx) => {
      const [row] = await tx`update public.students
        set full_name = ${input.fullName}, ugr = ${input.ugr}, department = ${dept.name}, department_id = ${dept.id}, campus = ${input.campus},
            phone_number = ${input.phoneNumber}, phone = ${input.phoneNumber}, updated_at = now()
        where id = ${id}
        returning *`
      if (!row) return null
      if (row.user_id) {
        await tx`update public.users set name = ${input.fullName}, department_id = ${dept.id}, updated_at = now() where id = ${row.user_id}`
      }
      const requestedNames = [...new Set(input.registeredCourses.map((name) => name.trim().toLowerCase()))]
      const matchedCourses = await tx`select id, name from public.courses where lower(trim(name)) in ${tx(requestedNames)} and department_id = ${dept.id} order by created_at asc, code asc`
      await tx`delete from public.course_enrollments where student_id = ${id}`
      if (matchedCourses.length) {
        await tx`insert into public.course_enrollments (course_id, student_id)
          values ${tx(matchedCourses.map((course: any) => ({ course_id: course.id, student_id: id })))}
          on conflict (course_id, student_id) do nothing`
      }
      return { row, matchedCourses }
    })
    if (!result) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    const { row, matchedCourses } = result
    const record = {
      _id: row.id,
      fullName: row.full_name,
      ugr: row.ugr,
      department: row.department,
      campus: row.campus,
      ...(row.phone_number != null ? { phoneNumber: row.phone_number } : {}),
      registeredCourses: matchedCourses.map((course: any) => course.name),
      createdAt: iso(row.created_at),
    }
    return NextResponse.json({ record })
  } catch (cause) {
    if (isUniqueViolation(cause)) return NextResponse.json({ error: 'That UGR is already registered.' }, { status: 409 })
    return NextResponse.json({ error: 'Could not update student record.' }, { status: 500 })
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  try {
    const { id } = await params
    if (!isObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 })
    const sql = getSql()
    const record = await loadStudentScope(sql, id)
    if (!record) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    if (guard.user.role === 'HOD' && record.department_id !== guard.departmentId) {
      return NextResponse.json({ error: 'This student belongs to another department.' }, { status: 403 })
    }
    const [attendance] = await sql`select id from public.attendance_records where student_id = ${id} limit 1`
    if (attendance) return NextResponse.json({ error: 'This student has attendance records and cannot be deleted.' }, { status: 409 })
    await sql`delete from public.students where id = ${id}`
    if (record.user_id) await sql`delete from public.users where id = ${record.user_id} and role = 'STUDENT'`.catch(() => undefined)
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Could not delete student record.' }, { status: 500 })
  }
}
