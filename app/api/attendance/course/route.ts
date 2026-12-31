import { error, json, objectIdSchema, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapAttendanceRecord } from '@/lib/rows'
import { isDenied, requireApiActor } from '@/lib/auth/guards'
import { canStaffViewCourse, loadCourseRef } from '@/lib/auth/scope'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const guard = await requireApiActor(['LECTURER', 'HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const courseId = new URL(request.url).searchParams.get('courseId')?.trim()
  if (!courseId || !objectIdSchema.safeParse(courseId).success) return error('A valid courseId is required')
  const sql = getSql()
  const course = await loadCourseRef(sql, courseId)
  if (!course) return error('Course not found.', 404)
  if (!canStaffViewCourse(actor, course)) return error('You do not have access to this course.', 403)
  const records = await sql`select * from public.attendance_records where course_id = ${courseId} order by check_in_time desc`
  return json({ records: records.map(mapAttendanceRecord) })
}
