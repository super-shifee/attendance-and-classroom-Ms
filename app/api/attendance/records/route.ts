import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapAttendanceRecord } from '@/lib/rows'
import { isDenied, requireAnyApiActor } from '@/lib/auth/guards'
import { visibleCourseIds, visibleStudentIds } from '@/lib/auth/scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireAnyApiActor()
  if (isDenied(guard)) return guard
  const actor = guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    const url = new URL(request.url)
    const requestedLimit = Number(url.searchParams.get('limit') ?? 100)
    const limit = Number.isFinite(requestedLimit) ? Math.trunc(Math.min(Math.max(requestedLimit, 1), 500)) : 100
    const sessionId = url.searchParams.get('sessionId')?.trim()
    const courseId = url.searchParams.get('courseId')?.trim()
    const studentId = url.searchParams.get('studentId')?.trim()
    const sql = getSql()

    const allowedCourses = await visibleCourseIds(sql, actor)
    if (courseId && allowedCourses !== 'all' && !allowedCourses.includes(courseId)) {
      return error('You do not have access to that course.', 403)
    }

    const filters: any[] = []
    if (actor.user.role === 'STUDENT') {
      if (!actor.student) return error('No student record is linked to this account.', 403)
      filters.push(sql`student_id = ${actor.student.id}`)
    } else {
      const allowedStudents = await visibleStudentIds(sql, actor)
      if (allowedStudents !== 'all') {
        if (studentId && !allowedStudents.includes(studentId)) return error('You do not have access to that student.', 403)
        if (allowedStudents.length) filters.push(sql`student_id in ${sql(allowedStudents)}`)
        else filters.push(sql`false`)
      } else if (studentId) {
        filters.push(sql`student_id = ${studentId}`)
      }
    }
    if (allowedCourses !== 'all') {
      if (allowedCourses.length) filters.push(sql`course_id in ${sql(allowedCourses)}`)
      else filters.push(sql`false`)
    }
    if (sessionId) filters.push(sql`session_id = ${sessionId}`)
    if (courseId) filters.push(sql`course_id = ${courseId}`)

    const where = filters.length ? sql`where ${filters.reduce((acc, filter) => sql`${acc} and ${filter}`)}` : sql``
    const records = await sql`select * from public.attendance_records ${where} order by check_in_time desc limit ${limit}`
    return json({ records: records.map(mapAttendanceRecord) })
  } catch (cause) {
    console.error('[attendance] records query failed', cause instanceof Error ? cause.message : cause)
    return error('Attendance records could not be loaded from the database.', 503)
  }
}
