import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql, isUniqueViolation } from '@/lib/db'
import { isDenied, requireAnyApiActor, requireApiActor } from '@/lib/auth/guards'
import { canStaffManageCourse, loadCourseRef, visibleCourseIds } from '@/lib/auth/scope'
import { isLegacyCourse } from '@/lib/rows'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const timePattern = /^([01]\d|2[0-3]):[0-5]\d$/

export async function GET() {
  const guard = await requireAnyApiActor()
  if (isDenied(guard)) return guard
  const actor = guard
  const sql = getSql()
  try {
    const scope = await visibleCourseIds(sql, actor)
    if (scope !== 'all' && !scope.length) return NextResponse.json({ entries: [] })
    const rows = scope === 'all'
      ? await sql`select t.id, t.course_id, t.classroom_id, t.day_of_week, t.start_time, t.end_time,
            c.code as course_code, c.name as course_name, l.full_name as lecturer_name,
            r.name as classroom_name, r.campus as classroom_campus
          from public.timetable_entries t
          join public.courses c on c.id = t.course_id
          left join public.lecturers l on l.id = c.lecturer_id
          left join public.classrooms r on r.id = t.classroom_id
          order by t.day_of_week asc, t.start_time asc`
      : await sql`select t.id, t.course_id, t.classroom_id, t.day_of_week, t.start_time, t.end_time,
            c.code as course_code, c.name as course_name, l.full_name as lecturer_name,
            r.name as classroom_name, r.campus as classroom_campus
          from public.timetable_entries t
          join public.courses c on c.id = t.course_id
          left join public.lecturers l on l.id = c.lecturer_id
          left join public.classrooms r on r.id = t.classroom_id
          where t.course_id in ${sql(scope)}
          order by t.day_of_week asc, t.start_time asc`
    const entries = rows.filter((row: any) => !isLegacyCourse({ code: row.course_code, name: row.course_name })).map((row: any) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      courseCode: row.course_code,
      courseName: row.course_name,
      lecturerName: row.lecturer_name ?? 'Unassigned',
      classroomId: row.classroom_id ? String(row.classroom_id) : null,
      classroomName: row.classroom_name ?? null,
      classroomCampus: row.classroom_campus ?? null,
      dayOfWeek: Number(row.day_of_week),
      startTime: String(row.start_time).slice(0, 5),
      endTime: String(row.end_time).slice(0, 5),
    }))
    return NextResponse.json({ entries })
  } catch (cause) {
    console.error('[timetable] load failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The timetable could not be loaded.' }, { status: 503 })
  }
}

const createSchema = z.object({
  courseId: z.string().regex(/^[a-f\d]{24}$/i),
  classroomId: z.string().regex(/^[a-f\d]{24}$/i).nullable().optional(),
  dayOfWeek: z.number().int().min(0).max(6),
  startTime: z.string().regex(timePattern, 'Start time must look like 09:00.'),
  endTime: z.string().regex(timePattern, 'End time must look like 10:30.'),
})

export async function POST(request: Request) {
  const guard = await requireApiActor(['HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = createSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Enter a valid timetable slot.' }, { status: 400 })
  const input = parsed.data
  if (input.endTime <= input.startTime) return NextResponse.json({ error: 'End time must be after the start time.' }, { status: 400 })
  const sql = getSql()
  try {
    const course = await loadCourseRef(sql, input.courseId)
    if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
    if (isLegacyCourse(course)) return NextResponse.json({ error: 'Historical courses cannot be scheduled.' }, { status: 410 })
    if (!canStaffManageCourse(actor, course)) return NextResponse.json({ error: 'You can only schedule courses in your department.' }, { status: 403 })
    if (input.classroomId) {
      const [classroom] = await sql`select id, department_id from public.classrooms where id = ${input.classroomId} limit 1`
      if (!classroom) return NextResponse.json({ error: 'Classroom not found.' }, { status: 404 })
      if (actor.user.role === 'HOD' && classroom.department_id && classroom.department_id !== actor.departmentId) {
        return NextResponse.json({ error: 'That classroom belongs to another department.' }, { status: 403 })
      }
    }
    const [entry] = await sql`insert into public.timetable_entries (course_id, classroom_id, day_of_week, start_time, end_time)
      values (${course.id}, ${input.classroomId ?? null}, ${input.dayOfWeek}, ${input.startTime}, ${input.endTime}) returning id`
    return NextResponse.json({ entry: { id: String(entry.id) } }, { status: 201 })
  } catch (cause) {
    if (isUniqueViolation(cause)) return NextResponse.json({ error: 'This course already has a class at that start time on that day.' }, { status: 409 })
    console.error('[timetable] insert failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The timetable slot could not be saved.' }, { status: 500 })
  }
}
