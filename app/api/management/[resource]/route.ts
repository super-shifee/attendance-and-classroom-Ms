import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql, isForeignKeyViolation, isUniqueViolation, type Db } from '@/lib/db'
import { isLegacyCourse, loadEnrollmentStudentIds, loadEnrollmentsByStudent, mapClassroom, mapCourse, mapLecturer, mapStudent } from '@/lib/rows'
import { z } from 'zod'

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
    department: text(body.department ?? body.departmentName) || 'Computer Science',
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

export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  const sql = getSql()
  try {
    if (resource === 'courses') {
      const rows = await sql`select c.*, l.id as lecturer_row_id, l.full_name as lecturer_full_name, l.staff_id as lecturer_staff_id
        from public.courses c left join public.lecturers l on l.id = c.lecturer_id
        order by c.code asc`
      const visible = rows.filter((record: any) => !isLegacyCourse(record))
      const studentIdsByCourse = await loadEnrollmentStudentIds(sql, visible.map((record: any) => record.id))
      const records = visible.map((record: any) => mapCourse(record, {
        lecturer: record.lecturer_row_id ? { id: record.lecturer_row_id, full_name: record.lecturer_full_name, staff_id: record.lecturer_staff_id } : null,
        studentIds: studentIdsByCourse.get(record.id) ?? [],
      }))
      console.info('[management] loaded records', { database: 'postgresql', resource, table: TABLES[resource], count: records.length })
      return json({ records })
    }
    if (resource === 'lecturers') {
      const rows = await sql`select * from public.lecturers order by full_name asc`
      const records = rows.map(mapLecturer)
      console.info('[management] loaded records', { database: 'postgresql', resource, table: TABLES[resource], count: records.length })
      return json({ records })
    }
    if (resource === 'classrooms') {
      const rows = await sql`select * from public.classrooms order by name asc`
      const records = rows.map(mapClassroom)
      console.info('[management] loaded records', { database: 'postgresql', resource, table: TABLES[resource], count: records.length })
      return json({ records })
    }
    const rows = await sql`select * from public.students order by full_name asc`
    const enrollments = await loadEnrollmentsByStudent(sql, rows.map((row: any) => row.id))
    const records = rows.map((row: any) => {
      const courses = enrollments.get(row.id) ?? []
      const student = mapStudent(row, { registeredCourses: courses.map((course) => course.name), registeredCourseIds: courses.map((course) => course._id) })
      return { ...student, courses }
    })
    console.info('[management] loaded records', { database: 'postgresql', resource, table: TABLES[resource], count: records.length })
    return json({ records })
  } catch (cause) { console.error('[management] records query failed', { resource, message: cause instanceof Error ? cause.message : cause }); return error('Records could not be loaded from the database.', 503) }
}

export async function PUT(request: Request, context: { params: Promise<{ resource: string }> }) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const recordId = id(body.id)
  if (!recordId) return error('A valid record id is required.')
  const sql = getSql()
  try {
    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      const [lecturer] = await sql`select id from public.lecturers where id = ${lecturerId} limit 1`
      if (!lecturer) return error('Selected lecturer was not found.', 404)
      const [duplicate] = await sql`select id from public.courses where code = ${code} and id <> ${recordId} limit 1`
      if (duplicate) return error('A course with this code already exists.', 409)
      const [row] = await sql`update public.courses set code = ${code}, name = ${name}, lecturer_id = ${lecturerId} where id = ${recordId} returning *`
      if (!row) return error('Course was not found.', 404)
      return json({ record: mapCourse(row, { studentIds: await courseStudentIds(sql, recordId) }) })
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      const [duplicate] = await sql`select id from public.lecturers where staff_id = ${staffId} and id <> ${recordId} limit 1`
      if (duplicate) return error('A lecturer with this staff ID already exists.', 409)
      const [row] = await sql`update public.lecturers set full_name = ${fullName}, staff_id = ${staffId}, campus = ${campus} where id = ${recordId} returning *`
      return row ? json({ record: mapLecturer(row) }) : error('Lecturer was not found.', 404)
    }
    if (resource === 'students') {
      const { fullName, ugr, department, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      const requestedCourseNames = Array.isArray(body.courseNames) ? body.courseNames.map((value: unknown) => text(value)).filter(Boolean) : []
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      const [duplicate] = await sql`select id from public.students where ugr = ${ugr} and id <> ${recordId} limit 1`
      if (duplicate) return error('A student with this UGR already exists.', 409)
      const result = await sql.begin(async (tx) => {
        const [row] = await tx`update public.students set full_name = ${fullName}, ugr = ${ugr}, department = ${department}, campus = ${campus}, phone = ${phone} where id = ${recordId} returning *`
        if (!row) return null
        const validCourses = courseIds.length
          ? await tx`select id, name from public.courses where id in ${tx(courseIds)} order by created_at asc, code asc`
          : []
        await tx`delete from public.course_enrollments where student_id = ${recordId}`
        if (validCourses.length) {
          await tx`insert into public.course_enrollments (course_id, student_id)
            values ${tx(validCourses.map((course: any) => ({ course_id: course.id, student_id: recordId })))}
            on conflict (course_id, student_id) do nothing`
        }
        const enrolled = await tx`select c.id, c.code, c.name from public.course_enrollments e join public.courses c on c.id = e.course_id
          where e.student_id = ${recordId} order by c.created_at asc, c.code asc`
        return { row, validCourses, enrolled }
      })
      if (!result) return error('Student was not found.', 404)
      const { row, validCourses, enrolled } = result
      const courseNames = enrolled.map((course: any) => course.name)
      const names = requestedCourseNames.length ? requestedCourseNames : (courseNames.length ? courseNames : validCourses.map((course: any) => course.name))
      return json({ record: mapStudent(row, { registeredCourses: names, registeredCourseIds: enrolled.map((course: any) => course.id) }) })
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    const [duplicate] = await sql`select id from public.classrooms where name = ${name} and campus = ${campus} and id <> ${recordId} limit 1`
    if (duplicate) return error('This classroom already exists on the selected campus.', 409)
    const [row] = await sql`update public.classrooms set name = ${name}, campus = ${campus}, latitude = ${latitude}, longitude = ${longitude}, radius_meters = ${radiusMeters} where id = ${recordId} returning *`
    return row ? json({ record: mapClassroom(row) }) : error('Classroom was not found.', 404)
  } catch (cause) {
    const unique = isUniqueViolation(cause)
    return unique ? error('A record with one of these unique values already exists.', 409) : error('The record could not be updated in the database.', 500)
  }
}

export async function DELETE(request: Request, context: { params: Promise<{ resource: string }> }) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  const recordId = id(new URL(request.url).searchParams.get('id'))
  if (!recordId) return error('A valid record id is required.')
  const sql = getSql()
  try {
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
    return rows.length ? json({ deleted: true, id: recordId }) : error('Record was not found.', 404)
  } catch (cause) {
    if (isForeignKeyViolation(cause)) return error('This record is still referenced by other records and cannot be deleted.', 409)
    return error('The record could not be deleted from the database.', 500)
  }
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const sql = getSql()
  try {
    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      const [lecturer] = await sql`select id from public.lecturers where id = ${lecturerId} limit 1`
      if (!lecturer) return error('Selected lecturer was not found.', 404)
      const [duplicate] = await sql`select id from public.courses where code = ${code} limit 1`
      if (duplicate) return error('A course with this code already exists.', 409)
      const [row] = await sql`insert into public.courses (code, name, lecturer_id) values (${code}, ${name}, ${lecturerId}) returning *`
      return json({ record: mapCourse(row, { studentIds: [] }) }, 201)
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      const [duplicate] = await sql`select id from public.lecturers where staff_id = ${staffId} limit 1`
      if (duplicate) return error('A lecturer with this staff ID already exists.', 409)
      const email = `${staffId.toLowerCase()}@attendly.local`
      const row = await sql.begin(async (tx) => {
        const [user] = await tx`insert into public.users (name, email, role) values (${fullName}, ${email}, 'LECTURER') returning id`
        const [lecturer] = await tx`insert into public.lecturers (user_id, full_name, staff_id, campus) values (${user.id}, ${fullName}, ${staffId}, ${campus}) returning *`
        return lecturer
      })
      return json({ record: mapLecturer(row) }, 201)
    }
    if (resource === 'students') {
      const { fullName, ugr, department, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      const requestedCourseNames = Array.isArray(body.courseNames) ? body.courseNames.map((value: unknown) => text(value)).filter(Boolean) : []
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      const [duplicate] = await sql`select id from public.students where ugr = ${ugr} limit 1`
      if (duplicate) return error('A student with this UGR already exists.', 409)
      const email = `${ugr.toLowerCase()}@attendly.local`
      const result = await sql.begin(async (tx) => {
        const [user] = await tx`insert into public.users (name, email, role) values (${fullName}, ${email}, 'STUDENT') returning id`
        const [row] = await tx`insert into public.students (user_id, full_name, ugr, department, campus, phone) values (${user.id}, ${fullName}, ${ugr}, ${department}, ${campus}, ${phone}) returning *`
        const validCourses = courseIds.length
          ? await tx`select id, name from public.courses where id in ${tx(courseIds)} order by created_at asc, code asc`
          : []
        if (validCourses.length) {
          await tx`insert into public.course_enrollments (course_id, student_id)
            values ${tx(validCourses.map((course: any) => ({ course_id: course.id, student_id: row.id })))}
            on conflict (course_id, student_id) do nothing`
        }
        const enrolled = await tx`select c.id, c.code, c.name from public.course_enrollments e join public.courses c on c.id = e.course_id
          where e.student_id = ${row.id} order by c.created_at asc, c.code asc`
        return { row, validCourses, enrolled }
      })
      const { row, validCourses, enrolled } = result
      const courseNames = enrolled.map((course: any) => course.name)
      const names = requestedCourseNames.length ? requestedCourseNames : (courseNames.length ? courseNames : validCourses.map((course: any) => course.name))
      const record = mapStudent(row, { registeredCourses: names, registeredCourseIds: enrolled.map((course: any) => course.id) })
      return json({ record }, 201)
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    const [duplicate] = await sql`select id from public.classrooms where name = ${name} and campus = ${campus} limit 1`
    if (duplicate) return error('This classroom already exists on the selected campus.', 409)
    const [row] = await sql`insert into public.classrooms (name, campus, latitude, longitude, radius_meters) values (${name}, ${campus}, ${latitude}, ${longitude}, ${radiusMeters}) returning *`
    return json({ record: mapClassroom(row) }, 201)
  } catch (cause) {
    if (isUniqueViolation(cause)) return error('A record with one of these unique values already exists.', 409)
    return error('The record could not be saved to the database.', 500)
  }
}
