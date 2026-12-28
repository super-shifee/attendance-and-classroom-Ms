import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapAttendanceRecord } from '@/lib/rows'

export async function GET(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const courseId = new URL(request.url).searchParams.get('courseId'); if (!courseId) return error('courseId is required')
  const sql = getSql()
  const records = await sql`select * from public.attendance_records where course_id = ${courseId} order by check_in_time desc`
  return json({ records: records.map(mapAttendanceRecord) })
}
