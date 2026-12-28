import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapAttendanceRecord } from '@/lib/rows'

export async function GET(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    const url = new URL(request.url)
    const requestedLimit = Number(url.searchParams.get('limit') ?? 100)
    const limit = Number.isFinite(requestedLimit) ? Math.trunc(Math.min(Math.max(requestedLimit, 1), 500)) : 100
    const sql = getSql()
    const sessionId = url.searchParams.get('sessionId')?.trim()
    const courseId = url.searchParams.get('courseId')?.trim()
    const ugr = url.searchParams.get('ugr')?.trim()
    const filters = []
    if (sessionId) filters.push(sql`session_id = ${sessionId}`)
    if (courseId) filters.push(sql`course_id = ${courseId}`)
    if (ugr) filters.push(sql`ugr = ${ugr.toUpperCase()}`)
    const where = filters.length ? sql`where ${filters.reduce((acc, filter) => sql`${acc} and ${filter}`)}` : sql``
    const records = await sql`select * from public.attendance_records ${where} order by check_in_time desc limit ${limit}`
    return json({ records: records.map(mapAttendanceRecord) })
  } catch {
    return error('Attendance records could not be loaded from the database.', 503)
  }
}
