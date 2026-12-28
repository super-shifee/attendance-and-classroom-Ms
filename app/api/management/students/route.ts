import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql, isUniqueViolation } from '@/lib/db'
import { loadEnrollmentsByStudent, mapStudent } from '@/lib/rows'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const objectId = z.string().regex(/^[a-f\d]{24}$/i)
const id = (value: unknown) => typeof value === 'string' && objectId.safeParse(value).success ? value : null

export async function GET() {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const sql = getSql()
  try {
    const rows = await sql`select id, user_id, full_name, ugr, department, campus, phone_number, phone, created_at, updated_at
      from public.students order by full_name asc`
    const enrollments = await loadEnrollmentsByStudent(sql, rows.map((row: any) => row.id))
    const records = rows.map((row: any) => {
      const courses = enrollments.get(row.id) ?? []
      const student = mapStudent(row, { registeredCourses: courses.map((course) => course.name), registeredCourseIds: courses.map((course) => course._id) })
      return {
        _id: student._id, fullName: student.fullName, ugr: student.ugr, department: student.department,
        campus: student.campus, userId: student.userId,
        registeredCourses: student.registeredCourses, registeredCourseIds: student.registeredCourseIds,
      }
    })
    return json({ records })
  } catch {
    return error('Students could not be loaded from the database.', 503)
  }
}

export async function PUT(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const studentId = id(body.studentId ?? body.id), courseId = id(body.courseId)
  if (!studentId || !courseId) return error('A valid student and course are required.')
  const sql = getSql()
  try {
    const [[student], [course]] = await Promise.all([
      sql`select id, full_name, ugr from public.students where id = ${studentId} limit 1`,
      sql`select id, code, name from public.courses where id = ${courseId} limit 1`,
    ])
    if (!student) return error('Student was not found.', 404)
    if (!course) return error('Course was not found.', 404)
    await sql`insert into public.course_enrollments (course_id, student_id) values (${course.id}, ${student.id})
      on conflict (course_id, student_id) do nothing`
    return json({ enrolled: true, student: { _id: student.id, fullName: student.full_name, ugr: student.ugr }, course: { _id: course.id, code: course.code, name: course.name } })
  } catch {
    return error('The student could not be enrolled in the database.', 500)
  }
}

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const fullName = text(body.fullName), ugr = text(body.ugr).toUpperCase(), department = text(body.department), campus = text(body.campus), courseId = id(body.courseId)
  if (!fullName || !ugr || !campus) return error('Full name, UGR, and campus are required.')
  const sql = getSql()
  try {
    const [existing] = await sql`select id from public.students where ugr = ${ugr} limit 1`
    if (existing) return error('A student with this UGR already exists.', 409)
    const [course] = courseId ? await sql`select id, name from public.courses where id = ${courseId} limit 1` : []
    if (courseId && !course) return error('Selected course was not found.', 404)
    const email = `${ugr.toLowerCase()}@attendly.local`
    const record = await sql.begin(async (tx) => {
      const [user] = await tx`insert into public.users (name, email, role) values (${fullName}, ${email}, 'STUDENT') returning id`
      const [student] = await tx`insert into public.students (user_id, full_name, ugr, department, campus)
        values (${user.id}, ${fullName}, ${ugr}, ${department}, ${campus}) returning *`
      if (course) {
        await tx`insert into public.course_enrollments (course_id, student_id) values (${course.id}, ${student.id})
          on conflict (course_id, student_id) do nothing`
      }
      return mapStudent(student, { registeredCourses: course ? [course.name] : [], registeredCourseIds: course ? [course.id] : [] })
    })
    return json({ record, enrolledCourseId: courseId }, 201)
  } catch (cause) {
    if (isUniqueViolation(cause)) return error('A student or user with this UGR already exists.', 409)
    return error('The student could not be saved to the database.', 500)
  }
}
