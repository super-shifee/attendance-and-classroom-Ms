import { error, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { getSql, isUniqueViolation } from '@/lib/db'
import { loadEnrollmentsByStudent, mapStudent } from '@/lib/rows'
import { z } from 'zod'

const studentInput = z.object({
  fullName: z.string().trim().min(2).max(120),
  ugr: z.string().trim().min(3).max(40),
  department: z.string().trim().max(120).optional().default(''),
  campus: z.string().trim().min(2).max(120),
  phoneNumber: z.string().trim().min(1).max(30),
  registeredCourses: z.array(z.string().trim().min(1)).min(1),
  courseId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
})

class StudentRegistrationError extends Error {
  status: number
  constructor(message: string, status: number) { super(message); this.status = status }
}

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const sql = getSql()
  const rows = await sql`select id, full_name, ugr, department, campus, phone_number, phone, created_at, updated_at
    from public.students order by created_at desc`
  const enrollments = await loadEnrollmentsByStudent(sql, rows.map((row: any) => row.id))
  const records = rows.map((row: any) => {
    const courses = enrollments.get(row.id) ?? []
    const student = mapStudent(row, { registeredCourses: courses.map((course) => course.name), registeredCourseIds: courses.map((course) => course._id) })
    return {
      _id: student._id,
      fullName: student.fullName,
      ugr: student.ugr,
      department: student.department,
      campus: student.campus,
      phoneNumber: student.phoneNumber,
      phone: student.phone,
      registeredCourses: student.registeredCourses,
      registeredCourseIds: student.registeredCourseIds,
      createdAt: student.createdAt,
    }
  })
  return json({ records, students: records })
}

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const parsed = studentInput.safeParse(await request.json())
  if (!parsed.success) return error('Enter all student information and select at least one course.')
  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9/ _-]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')
  const sql = getSql()
  const [existing] = await sql`select id from public.students where ugr = ${ugr} limit 1`
  if (existing) return error('That UGR is already registered.', 409)
  const email = `${ugr.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@student.attendly.local`
  try {
    const record = await sql.begin(async (tx) => {
      const selectedCourses = await tx`select id, name from public.courses where name in ${tx(input.registeredCourses)} order by created_at asc, code asc`
      if (selectedCourses.length !== input.registeredCourses.length) {
        throw new StudentRegistrationError('One or more selected courses do not exist in the database.', 400)
      }
      const [user] = await tx`insert into public.users (name, email, role) values (${normalizeName(input.fullName)}, ${email}, 'STUDENT') returning id`
      const [studentRow] = await tx`insert into public.students (user_id, full_name, ugr, department, campus, phone_number, phone)
        values (${user.id}, ${input.fullName.trim().replace(/\s+/g, ' ')}, ${ugr}, ${input.department}, ${input.campus.trim()}, ${input.phoneNumber.trim()}, ${input.phoneNumber.trim()})
        returning *`
      const courseIds: string[] = selectedCourses.map((course: any) => course.id)
      const enrollmentIds = [...courseIds]
      if (input.courseId && !enrollmentIds.some((courseId) => courseId === input.courseId)) enrollmentIds.push(input.courseId)
      if (enrollmentIds.length) {
        const enrolled = await tx`insert into public.course_enrollments (course_id, student_id)
          select id, ${studentRow.id} from public.courses where id in ${tx(enrollmentIds)}
          on conflict (course_id, student_id) do nothing
          returning course_id`
        if (enrolled.length !== enrollmentIds.length) {
          throw new StudentRegistrationError('Student was registered, but one or more selected courses do not exist.', 400)
        }
      }
      return mapStudent(studentRow, { registeredCourses: selectedCourses.map((course: any) => course.name), registeredCourseIds: courseIds })
    })
    return json({ record, student: record }, 201)
  } catch (cause) {
    if (cause instanceof StudentRegistrationError) return error(cause.message, cause.status)
    if (isUniqueViolation(cause)) return error('That UGR or student account is already registered.', 409)
    throw cause
  }
}

export { studentInput }
