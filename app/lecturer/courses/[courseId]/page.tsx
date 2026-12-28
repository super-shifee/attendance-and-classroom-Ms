import Link from 'next/link'
import { notFound } from 'next/navigation'
import { getSql } from '@/lib/db'
import { iso } from '@/lib/rows'
import CourseStudentsAttendance from '@/components/course-students-attendance'

export const dynamic = 'force-dynamic'

export default async function CourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  if (!/^[a-f\d]{24}$/i.test(courseId)) notFound()
  const sql = getSql()

  const [course] = await sql`select c.id, c.code, c.name, l.full_name as lecturer_full_name
    from public.courses c left join public.lecturers l on l.id = c.lecturer_id
    where c.id = ${courseId} limit 1`
  if (!course) notFound()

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

  return <main className="min-h-screen bg-[#f7f8fc] p-5 text-[#171a2b] sm:p-8 lg:p-10"><div className="mx-auto max-w-7xl">
    <Link href="/lecturer/courses" className="inline-flex items-center gap-2 text-xs font-bold text-[#5046e5] hover:text-[#3931bd]">← Back to My Courses</Link>
    <header className="mt-6 rounded-3xl border border-[#e8e9f1] bg-white p-6 sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Course details</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{course.code} · {course.name}</h1><p className="mt-2 text-sm text-[#858698]">{course.lecturer_full_name ? `Lecturer: ${course.lecturer_full_name}` : 'Lecturer assignment unavailable'}</p></header>
    <CourseStudentsAttendance
      students={students.map((student: any) => ({ id: String(student.id), fullName: student.full_name, ugr: student.ugr, department: student.department }))}
      sessions={sessions.map((session: any) => ({ id: String(session.id), startsAt: iso(session.starts_at)!, endsAt: iso(session.ends_at)!, expiresAt: iso(session.expires_at)!, closedAt: iso(session.closed_at), status: session.status }))}
      records={attendanceRecords.filter((record: any) => String(record.course_id) === String(course.id) && studentIds.has(String(record.student_id)) && sessionIds.has(String(record.session_id))).map((record: any) => ({ id: String(record.id), studentId: String(record.student_id), sessionId: String(record.session_id), status: record.status, date: iso(record.date)!, checkInTime: iso(record.check_in_time)! }))}
    />
  </div></main>
}
