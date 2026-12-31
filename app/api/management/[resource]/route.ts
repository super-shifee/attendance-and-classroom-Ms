import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql, isForeignKeyViolation, isUniqueViolation, type Db } from '@/lib/db'
import { isLegacyCourse, loadEnrollmentStudentIds, loadEnrollmentsByStudent, mapClassroom, mapCourse, mapLecturer, mapStudent } from '@/lib/rows'
import { z } from 'zod'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import type { Actor } from '@/lib/auth/actor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Resource = 'courses' | 'lecturers' | 'classrooms' | 'students'
const RESOURCES: Resource[] = ['courses', 'lecturers', 'classrooms', 'students']
const TABLES: Record<Resource, string> = { courses: 'courses', lecturers: 'lecturers', classrooms: 'classrooms', students: 'students' }

function isResource(value: string): value is Resource { return (RESOURCES as string[]).includes(value) }
function text(value: unknown) { return typeof value === 'string' ? value.trim() : '' }
function studentFields(body: any) {
  return {
    fullName: text(body.fullName ?? body.full_name ?? body.name),
    ugr: text(body.ugr ?? body.UGR ?? body.studentId).toUpperCase(),
    department: text(body.department ?? body.departmentName),
    campus: text(body.campus ?? body.campusName) || 'AU Woliso Campus',
    phone: text(body.phone ?? body.phoneNumber ?? body.phone_number),
  }
}
const objectId = z.string().regex(/^[a-f\d]{24}$/i)
function id(value: unknown) { return typeof value === 'string' && objectId.safeParse(value).success ? value : null }

async function courseStudentIds(sql: Db, courseId: string) {
  const rows = await sql`select student_id from public.course_enrollments where course_id = ${courseId}`
  return rows.map((row: any) => row.student_id)
}

type Guarded = { actor: Actor; departmentId: string | null; isAdmin: boolean }

/** ADMIN manages every department; HOD only their own department (never movable). */
async function guardManage(): Promise<Guarded | Response> {
  const guard = await requireApiActor(['ADMIN', 'HOD'])
  if (isDenied(guard)) return guard
  if (guard.user.role === 'HOD' && !guard.departmentId) return error('Your HOD account is not linked to a department.', 403)
  return { actor: guard, departmentId: guard.user.role === 'HOD' ? guard.departmentId : null, isAdmin: guard.user.role === 'ADMIN' }
}

/** Resolves the department for a create operation. */
async function targetDepartment(sql: Db, guard: Guarded, requested: unknown): Promise<{ id: string; name: string } | null> {
  const deptId = guard.isAdmin ? id(requested) : guard.departmentId
  if (!deptId) return null
  const [dept] = await sql`select id, name from public.departments where id = ${deptId} limit 1`
  return dept ? { id: String(dept.id), name: dept.name } : null
}

async function existingDepartment(sql: Db, resource: Resource, recordId: string): Promise<string | null | undefined> {
  const rows = await sql`select department_id from ${sql(`public.${TABLES[resource]}`)} where id = ${recordId} limit 1`
  if (!rows.length) return undefined
  return rows[0].department_id ?? null
}

export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  const guard = await guardManage(); if (guard instanceof Response) return guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  const sql = getSql()
  const deptId = guard.departmentId
  try {
    if (resource === 'courses') {
      const rows = guard.isAdmin
        ? await sql`select c.*, l.id as lecturer_row_id, l.full_name as lecturer_full_name, l.staff_id as lecturer_staff_id
            from public.courses c left join public.lecturers l on l.id = c.lecturer_id order by c.code asc`
        : await sql`select c.*, l.id as lecturer_row_id, l.full_name as lecturer_full_name, l.staff_id as lecturer_staff_id
            from public.courses c left join public.lecturers l on l.id = c.lecturer_id
            where c.department_id = ${deptId} order by c.code asc`
      const visible = rows.filter((record: any) => !isLegacyCourse(record))
      const studentIdsByCourse = await loadEnrollmentStudentIds(sql, visible.map((record: any) => record.id))
      const records = visible.map((record: any) => ({
        ...mapCourse(record, {
          lecturer: record.lecturer_row_id ? { id: record.lecturer_row_id, full_name: record.lecturer_full_name, staff_id: record.lecturer_staff_id } : null,
          studentIds: studentIdsByCourse.get(record.id) ?? [],
        }),
        departmentId: record.department_id ?? null,
      }))
      return json({ records })
    }
    if (resource === 'lecturers') {
      const rows = guard.isAdmin
        ? await sql`select * from public.lecturers order by full_name asc`
        : await sql`select * from public.lecturers where department_id = ${deptId} order by full_name asc`
      return json({ records: rows.map((row: any) => ({ ...mapLecturer(row), departmentId: row.department_id ?? null })) })
    }
    if (resource === 'classrooms') {
      const rows = guard.isAdmin
        ? await sql`select * from public.classrooms order by name asc`
        : await sql`select * from public.classrooms where department_id = ${deptId} order by name asc`
      return json({ records: rows.map((row: any) => ({ ...mapClassroom(row), departmentId: row.department_id ?? null })) })
    }
    const rows = guard.isAdmin
      ? await sql`select * from public.students order by full_name asc`
      : await sql`select * from public.students where department_id = ${deptId} order by full_name asc`
    const enrollments = await loadEnrollmentsByStudent(sql, rows.map((row: any) => row.id))
    const accounts = rows.length
      ? await sql`select id, status, last_login_at, (password_hash is not null) as activated from public.users where id in ${sql(rows.map((row: any) => row.user_id).filter(Boolean))}`
      : []
    const accountsById = new Map(accounts.map((account: any) => [String(account.id), account]))
    const records = rows.map((row: any) => {
      const courses = enrollments.get(row.id) ?? []
      const student = mapStudent(row, { registeredCourses: courses.map((course) => course.name), registeredCourseIds: courses.map((course) => course._id) })
      const account: any = accountsById.get(String(row.user_id))
      return {
        ...student,
        departmentId: row.department_id ?? null,
        courses,
        accountStatus: account?.status ?? null,
        activated: Boolean(account?.activated),
        lastLoginAt: account?.last_login_at ? new Date(account.last_login_at).toISOString() : null,
      }
    })
    return json({ records })
  } catch (cause) {
    console.error('[management] records query failed', { resource, message: cause instanceof Error ? cause.message : cause })
    return error('Records could not be loaded from the database.', 503)
  }
}

export async function PUT(request: Request, context: { params: Promise<{ resource: string }> }) {
  const guard = await guardManage(); if (guard instanceof Response) return guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const recordId = id(body.id)
  if (!recordId) return error('A valid record id is required.')
  const sql = getSql()
  try {
    const currentDept = await existingDepartment(sql, resource, recordId)
    if (currentDept === undefined) return error('Record was not found.', 404)
    if (!guard.isAdmin && currentDept !== guard.departmentId) return error('This record belongs to another department.', 403)
    const dept = guard.isAdmin ? await targetDepartment(sql, guard, body.departmentId ?? currentDept) : await targetDepartment(sql, guard, null)
    if (!dept) return error('Select a valid department for this record.', 400)

    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      const [lecturer] = await sql`select id, department_id from public.lecturers where id = ${lecturerId} limit 1`
      if (!lecturer) return error('Selected lecturer was not found.', 404)
      if (lecturer.department_id && lecturer.department_id !== dept.id) return error('Selected lecturer belongs to another department.', 403)
      const [duplicate] = await sql`select id from public.courses where code = ${code} and id <> ${recordId} limit 1`
      if (duplicate) return error('A course with this code already exists.', 409)
      const [row] = await sql`update public.courses set code = ${code}, name = ${name}, lecturer_id = ${lecturerId}, department_id = ${dept.id}, updated_at = now()
        where id = ${recordId} returning *`
      if (!row) return error('Course was not found.', 404)
      return json({ record: { ...mapCourse(row, { studentIds: await courseStudentIds(sql, recordId) }), departmentId: row.department_id ?? null } })
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      const [duplicate] = await sql`select id from public.lecturers where staff_id = ${staffId} and id <> ${recordId} limit 1`
      if (duplicate) return error('A lecturer with this staff ID already exists.', 409)
      const row = await sql.begin(async (tx) => {
        const [updated] = await tx`update public.lecturers set full_name = ${fullName}, staff_id = ${staffId}, campus = ${campus},
            department_id = ${dept.id}, updated_at = now() where id = ${recordId} returning *`
        if (!updated) return null
        await tx`update public.users set name = ${fullName}, department_id = ${dept.id}, updated_at = now() where id = ${updated.user_id}`
        return updated
      })
      return row ? json({ record: { ...mapLecturer(row), departmentId: row.department_id ?? null } }) : error('Lecturer was not found.', 404)
    }
    if (resource === 'students') {
      const { fullName, ugr, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      const [duplicate] = await sql`select id from public.students where ugr = ${ugr} and id <> ${recordId} limit 1`
      if (duplicate) return error('A student with this UGR already exists.', 409)
      const result = await sql.begin(async (tx) => {
        const [row] = await tx`update public.students set full_name = ${fullName}, ugr = ${ugr}, department = ${dept.name}, department_id = ${dept.id},
            campus = ${campus}, phone = ${phone || null}, phone_number = ${phone || null}, updated_at = now()
          where id = ${recordId} returning *`
        if (!row) return null
        if (row.user_id) {
          await tx`update public.users set name = ${fullName}, department_id = ${dept.id}, updated_at = now() where id = ${row.user_id}`
        }
        const validCourses = courseIds.length
          ? await tx`select id, name from public.courses where id in ${tx(courseIds)} and department_id = ${dept.id} order by created_at asc, code asc`
          : []
        await tx`delete from public.course_enrollments where student_id = ${recordId}`
        if (validCourses.length) {
          await tx`insert into public.course_enrollments (course_id, student_id)
            values ${tx(validCourses.map((course: any) => ({ course_id: course.id, student_id: recordId })))}
            on conflict (course_id, student_id) do nothing`
        }
        const enrolled = await tx`select c.id, c.code, c.name from public.course_enrollments e join public.courses c on c.id = e.course_id
          where e.student_id = ${recordId} order by c.created_at asc, c.code asc`
        return { row, enrolled }
      })
      if (!result) return error('Student was not found.', 404)
      const { row, enrolled } = result
      const record = {
        ...mapStudent(row, { registeredCourses: enrolled.map((course: any) => course.name), registeredCourseIds: enrolled.map((course: any) => course.id) }),
        departmentId: row.department_id ?? null,
        courses: enrolled,
      }
      return json({ record })
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    const [duplicate] = await sql`select id from public.classrooms where name = ${name} and campus = ${campus} and id <> ${recordId} limit 1`
    if (duplicate) return error('This classroom already exists on the selected campus.', 409)
    const [row] = await sql`update public.classrooms set name = ${name}, campus = ${campus}, latitude = ${latitude}, longitude = ${longitude},
        radius_meters = ${radiusMeters}, department_id = ${dept.id}, updated_at = now() where id = ${recordId} returning *`
    return row ? json({ record: { ...mapClassroom(row), departmentId: row.department_id ?? null } }) : error('Classroom was not found.', 404)
  } catch (cause) {
    const unique = isUniqueViolation(cause)
    return unique ? error('A record with one of these unique values already exists.', 409) : error('The record could not be updated in the database.', 500)
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ resource: string }> }) {
  const guard = await guardManage(); if (guard instanceof Response) return guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  const recordId = id(new URL(request.url).searchParams.get('id'))
  if (!recordId) return error('A valid record id is required.')
  const sql = getSql()
  try {
    const currentDept = await existingDepartment(sql, resource, recordId)
    if (currentDept === undefined) return error('Record was not found.', 404)
    if (!guard.isAdmin && currentDept !== guard.departmentId) return error('This record belongs to another department.', 403)

    if (resource === 'lecturers') {
      const [course] = await sql`select id from public.courses where lecturer_id = ${recordId} limit 1`
      if (course) return error('This lecturer owns courses and cannot be deleted.', 409)
      const [session] = await sql`select id from public.attendance_sessions where lecturer_id = ${recordId} limit 1`
      if (session) return error('This lecturer has attendance sessions and cannot be deleted.', 409)
    }
    if (resource === 'courses') {
      const [session] = await sql`select id from public.attendance_sessions where course_id = ${recordId} limit 1`
      if (session) return error('This course has attendance sessions and cannot be deleted.', 409)
    }
    if (resource === 'classrooms') {
      const [session] = await sql`select id from public.attendance_sessions where classroom_id = ${recordId} limit 1`
      if (session) return error('This classroom has attendance sessions and cannot be deleted.', 409)
    }
    if (resource === 'students') {
      const [attendance] = await sql`select id from public.attendance_records where student_id = ${recordId} limit 1`
      if (attendance) return error('This student has attendance records and cannot be deleted.', 409)
    }
    const rows = await sql`delete from ${sql(`public.${TABLES[resource]}`)} where id = ${recordId} returning id`
    if (!rows.length) return error('Record was not found.', 404)
    if (resource === 'students') {
      const { searchParams } = new URL(request.url)
      const userId = id(searchParams.get('userId'))
      if (userId) await sql`delete from public.users where id = ${userId} and role = 'STUDENT'`.catch(() => undefined)
    }
    return json({ deleted: true, id: recordId })
  } catch (cause) {
    if (isForeignKeyViolation(cause)) return error('This record is still referenced by other records and cannot be deleted.', 409)
    return error('The record could not be deleted from the database.', 500)
  }
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  const guard = await guardManage(); if (guard instanceof Response) return guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const sql = getSql()
  try {
    const dept = await targetDepartment(sql, guard, body.departmentId)
    if (!dept) return error('Select a valid department for this record.', 400)

    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      const [lecturer] = await sql`select id, department_id from public.lecturers where id = ${lecturerId} limit 1`
      if (!lecturer) return error('Selected lecturer was not found.', 404)
      if (lecturer.department_id && lecturer.department_id !== dept.id) return error('Selected lecturer belongs to another department.', 403)
      const [duplicate] = await sql`select id from public.courses where code = ${code} limit 1`
      if (duplicate) return error('A course with this code already exists.', 409)
      const [row] = await sql`insert into public.courses (code, name, lecturer_id, department_id) values (${code}, ${name}, ${lecturerId}, ${dept.id}) returning *`
      return json({ record: { ...mapCourse(row, { studentIds: [] }), departmentId: row.department_id ?? null } }, 201)
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      const [duplicate] = await sql`select id from public.lecturers where staff_id = ${staffId} limit 1`
      if (duplicate) return error('A lecturer with this staff ID already exists.', 409)
      const email = text(body.email).toLowerCase() || `${staffId.toLowerCase()}@attendly.local`
      const [emailTaken] = await sql`select id from public.users where lower(email) = ${email} limit 1`
      if (emailTaken) return error('A user with this email already exists.', 409)
      const row = await sql.begin(async (tx) => {
        const [user] = await tx`insert into public.users (name, email, role, status, department_id) values (${fullName}, ${email}, 'LECTURER', 'ACTIVE', ${dept.id}) returning id`
        const [lecturer] = await tx`insert into public.lecturers (user_id, full_name, staff_id, campus, department_id) values (${user.id}, ${fullName}, ${staffId}, ${campus}, ${dept.id}) returning *`
        return lecturer
      })
      return json({ record: { ...mapLecturer(row), departmentId: row.department_id ?? null, userId: row.user_id } }, 201)
    }
    if (resource === 'students') {
      const { fullName, ugr, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      const [duplicate] = await sql`select id from public.students where ugr = ${ugr} limit 1`
      if (duplicate) return error('A student with this UGR already exists.', 409)
      const email = text(body.email).toLowerCase() || `${ugr.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@student.attendly.local`
      const [emailTaken] = await sql`select id from public.users where lower(email) = ${email} limit 1`
      if (emailTaken) return error('A user with this email already exists.', 409)
      const result = await sql.begin(async (tx) => {
        const [user] = await tx`insert into public.users (name, email, role, status, department_id) values (${fullName}, ${email}, 'STUDENT', 'ACTIVE', ${dept.id}) returning id`
        const [row] = await tx`insert into public.students (user_id, full_name, ugr, department, department_id, campus, phone, phone_number)
          values (${user.id}, ${fullName}, ${ugr}, ${dept.name}, ${dept.id}, ${campus}, ${phone || null}, ${phone || null}) returning *`
        const validCourses = courseIds.length
          ? await tx`select id, name from public.courses where id in ${tx(courseIds)} and department_id = ${dept.id} order by created_at asc, code asc`
          : []
        if (validCourses.length) {
          await tx`insert into public.course_enrollments (course_id, student_id)
            values ${tx(validCourses.map((course: any) => ({ course_id: course.id, student_id: row.id })))}
            on conflict (course_id, student_id) do nothing`
        }
        const enrolled = await tx`select c.id, c.code, c.name from public.course_enrollments e join public.courses c on c.id = e.course_id
          where e.student_id = ${row.id} order by c.created_at asc, c.code asc`
        return { row, enrolled }
      })
      const { row, enrolled } = result
      const record = {
        ...mapStudent(row, { registeredCourses: enrolled.map((course: any) => course.name), registeredCourseIds: enrolled.map((course: any) => course.id) }),
        departmentId: row.department_id ?? null,
        courses: enrolled,
        accountStatus: 'ACTIVE',
        activated: false,
      }
      return json({ record }, 201)
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    const [duplicate] = await sql`select id from public.classrooms where name = ${name} and campus = ${campus} limit 1`
    if (duplicate) return error('This classroom already exists on the selected campus.', 409)
    const [row] = await sql`insert into public.classrooms (name, campus, latitude, longitude, radius_meters, department_id)
      values (${name}, ${campus}, ${latitude}, ${longitude}, ${radiusMeters}, ${dept.id}) returning *`
    return json({ record: { ...mapClassroom(row), departmentId: row.department_id ?? null } }, 201)
  } catch (cause) {
    if (isUniqueViolation(cause)) return error('A record with one of these unique values already exists.', 409)
    return error('The record could not be saved to the database.', 500)
  }
}
