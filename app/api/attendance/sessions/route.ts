import { createQr, createSessionSchema, error, json, objectIdSchema, requireDb } from '@/lib/attendance-api'
import { PublicUrlConfigurationError, attendanceUrl } from '@/lib/public-url'
import { getSql } from '@/lib/db'
import { isLegacyCourse, mapSession } from '@/lib/rows'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import { visibleCourseIds, type IdScope } from '@/lib/auth/scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function validId(value: string) { return objectIdSchema.safeParse(value).success }

function scopeClause(sql: any, column: any, scope: IdScope) {
  if (scope === 'all') return sql`true`
  if (!scope.length) return sql`false`
  return sql`${column} in ${sql(scope)}`
}

export async function POST(request: Request) {
  const guard = await requireApiActor(['LECTURER'])
  if (isDenied(guard)) return guard
  const actor = guard
  if (!actor.lecturer) return error('No lecturer record is linked to this account.', 403)

  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = createSessionSchema.safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid request')
  const input = parsed.data
  if (!validId(input.courseId)) return error('Course identifier is not a valid database identifier.')
  if (!validId(input.classroomId)) return error('Classroom identifier is not a valid database identifier.')
  const sql = getSql()
  const [[course], [classroom]] = await Promise.all([
    sql`select id, code, name, lecturer_id, department_id from public.courses where id = ${input.courseId} limit 1`,
    sql`select id, name, campus, department_id from public.classrooms where id = ${input.classroomId} limit 1`,
  ])
  if (!course) return error(`Course not found for identifier ${input.courseId}.`, 404)
  if (isLegacyCourse(course)) return error('Data Structures is a historical course and cannot receive new attendance sessions.', 410)
  if (String(course.lecturer_id) !== String(actor.lecturer.id)) return error('You can only start attendance for courses assigned to you.', 403)
  if (!classroom) return error(`Classroom not found for identifier ${input.classroomId}.`, 404)
  if (actor.departmentId && classroom.department_id && classroom.department_id !== actor.departmentId) {
    return error('That classroom belongs to another department.', 403)
  }

  let publicUrl: string
  try {
    publicUrl = attendanceUrl('validation-token', request)
  } catch (cause) {
    const message = cause instanceof PublicUrlConfigurationError ? cause.message : 'APP_URL is invalid.'
    return error(`The production attendance URL is not configured. ${message} Set APP_URL to the public HTTPS domain.`, 503)
  }
  let sessionId = ''
  try {
    const startsAt = new Date()
    const endsAt = new Date(startsAt.getTime() + input.durationMinutes * 60_000)
    const expiresAt = new Date(endsAt)
    const [created] = await sql`insert into public.attendance_sessions (course_id, lecturer_id, classroom_id, starts_at, ends_at, expires_at, grace_period_minutes, status)
      values (${course.id}, ${actor.lecturer.id}, ${classroom.id}, ${startsAt}, ${endsAt}, ${expiresAt}, ${input.gracePeriodMinutes}, 'OPEN')
      returning *`
    sessionId = created.id
    const [savedSession] = await sql`select * from public.attendance_sessions where id = ${sessionId} and status = 'OPEN' limit 1`
    if (!savedSession) throw new Error('The attendance session could not be verified after saving.')
    const session = mapSession(savedSession)
    const token = await createQr(session)
    return json({ session, token, url: attendanceUrl(token, request), expiresAt: session.expiresAt, publicUrl }, 201)
  } catch (cause) {
    if (sessionId) {
      await sql`delete from public.attendance_sessions where id = ${sessionId} and status = 'OPEN'`.catch(() => undefined)
    }
    console.error('[attendance] session creation failed', cause instanceof Error ? cause.message : cause)
    return error('The attendance session and QR code could not be created.', 500)
  }
}

export async function GET() {
  const guard = await requireApiActor(['LECTURER', 'HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const sql = getSql()
  try {
    const scope = await visibleCourseIds(sql, actor)
    const deptId = actor.departmentId
    const [sessionRows, courseRows, lecturerRows, classroomRows] = await Promise.all([
      sql`select s.* from public.attendance_sessions s
        where s.status = 'OPEN' and ${scopeClause(sql, sql`s.course_id`, scope)}
        order by s.starts_at asc limit 50`,
      sql`select id, code, name, lecturer_id, department_id from public.courses order by code asc`,
      actor.user.role === 'LECTURER' && actor.lecturer
        ? sql`select id, full_name, staff_id from public.lecturers where id = ${actor.lecturer.id}`
        : actor.user.role === 'HOD'
          ? sql`select id, full_name, staff_id from public.lecturers where department_id = ${actor.departmentId} order by full_name asc`
          : sql`select id, full_name, staff_id from public.lecturers order by full_name asc`,
      actor.user.role === 'HOD' || (actor.user.role === 'LECTURER' && deptId)
        ? sql`select id, name, campus from public.classrooms where department_id = ${deptId} order by name asc`
        : sql`select id, name, campus from public.classrooms order by name asc`,
    ])
    const visibleIds = scope === 'all' ? null : new Set(scope)
    const visibleCourses = courseRows.filter((course: any) => !isLegacyCourse({ code: course.code, name: course.name }) && (!visibleIds || visibleIds.has(String(course.id))))
    const options = {
      courses: visibleCourses.map((course: any) => ({ _id: String(course.id), code: course.code, name: course.name, lecturerId: course.lecturer_id ? String(course.lecturer_id) : undefined })),
      lecturers: lecturerRows.map((lecturer: any) => ({ _id: String(lecturer.id), fullName: lecturer.full_name, staffId: lecturer.staff_id })),
      classrooms: classroomRows.map((classroom: any) => ({ _id: String(classroom.id), name: classroom.name, campus: classroom.campus })),
    }
    const sessions = sessionRows.map(mapSession)
    const counts = { courses: options.courses.length, lecturers: options.lecturers.length, classrooms: options.classrooms.length }
    console.info('[attendance] loaded session options', { role: actor.user.role, counts })
    return json({ sessions, options, counts })
  } catch (cause) {
    console.error('[attendance] failed to load session options', cause instanceof Error ? cause.message : cause)
    return error('Course, lecturer, and classroom options could not be loaded from the database.', 503)
  }
}
