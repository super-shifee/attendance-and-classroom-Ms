import { NextResponse } from 'next/server'
import { getSql, isUniqueViolation } from '@/lib/db'
import { iso } from '@/lib/rows'
import { studentInput } from '../route'

const isObjectId = (value: string) => /^[a-f\d]{24}$/i.test(value)

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  try {
    const { id } = await params
    if (!isObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 })
    const parsed = studentInput.safeParse(await request.json())
    if (!parsed.success) return NextResponse.json({ error: 'Enter all student information and select at least one course.' }, { status: 400 })
    const input = parsed.data
    const sql = getSql()
    const result = await sql.begin(async (tx) => {
      const [row] = await tx`update public.students
        set full_name = ${input.fullName}, ugr = ${input.ugr}, department = ${input.department}, campus = ${input.campus}, phone_number = ${input.phoneNumber}
        where id = ${id}
        returning *`
      if (!row) return null
      const requestedNames = [...new Set(input.registeredCourses.map((name) => name.trim().toLowerCase()))]
      const matchedCourses = await tx`select id, name from public.courses where lower(trim(name)) in ${tx(requestedNames)} order by created_at asc, code asc`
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
  try {
    const { id } = await params
    if (!isObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 })
    const sql = getSql()
    const [record] = await sql`select id from public.students where id = ${id} limit 1`
    if (!record) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 })
    const [attendance] = await sql`select id from public.attendance_records where student_id = ${id} limit 1`
    if (attendance) return NextResponse.json({ error: 'This student has attendance records and cannot be deleted.' }, { status: 409 })
    await sql`delete from public.students where id = ${id}`
    return NextResponse.json({ ok: true })
  } catch {
    return NextResponse.json({ error: 'Could not delete student record.' }, { status: 500 })
  }
}
