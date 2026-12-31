import type { Db } from '@/lib/db'
import { iso } from '@/lib/rows'

export async function loadCourseDetail(sql: Db, courseId: string) {
  const [course] = await sql`select c.id, c.code, c.name, c.lecturer_id, c.department_id, l.full_name as lecturer_full_name
    from public.courses c left join public.lecturers l on l.id = c.lecturer_id
    where c.id = ${courseId} limit 1`
  if (!course) return null

  const [students, sessions, attendanceRecords] = await Promise.all([
    sql`select s.id, s.full_name, s.ugr, s.department
      from public.course_enrollments e join public.students s on s.id = e.student_id
      where e.course_id = ${course.id} order by s.full_name asc`,
    sql`select id, starts_at, ends_at, expires_at, status, closed_at
      from public.attendance_sessions where course_id = ${course.id} order by starts_at desc`,
    sql`select id, student_id, session_id, course_id, status, date, check_in_time
      from public.attendance_records where course_id = ${course.id} order by check_in_time desc`,
  ])

  const studentIds = new Set(students.map((student: any) => String(student.id)))
  const sessionIds = new Set(sessions.map((session: any) => String(session.id)))

  return {
    course: {
      id: String(course.id),
      code: course.code,
      name: course.name,
      lecturerId: course.lecturer_id ? String(course.lecturer_id) : null,
      departmentId: course.department_id ?? null,
      lecturerName: course.lecturer_full_name as string | null,
    },
    students: students.map((student: any) => ({ id: String(student.id), fullName: student.full_name, ugr: student.ugr, department: student.department })),
    sessions: sessions.map((session: any) => ({
      id: String(session.id),
      startsAt: iso(session.starts_at)!,
      endsAt: iso(session.ends_at)!,
      expiresAt: iso(session.expires_at)!,
      closedAt: iso(session.closed_at),
      status: session.status,
    })),
    records: attendanceRecords
      .filter((record: any) => String(record.course_id) === String(course.id) && studentIds.has(String(record.student_id)) && sessionIds.has(String(record.session_id)))
      .map((record: any) => ({
        id: String(record.id),
        studentId: String(record.student_id),
        sessionId: String(record.session_id),
        status: record.status,
        date: iso(record.date)!,
        checkInTime: iso(record.check_in_time)!,
      })),
  }
}
