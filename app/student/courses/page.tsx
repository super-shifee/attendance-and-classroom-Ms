import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Card, EmptyState, PageHeader, ProgressBar } from '@/components/ui-kit'
import { computeStudentAttendance } from '@/lib/attendance-stats'
import { loadSessionsForCourses } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My courses' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function StudentCoursesPage() {
  const actor = await requirePageRole('STUDENT')
  const student = actor.student
  if (!student) return <EmptyState title="No student record is linked to this account" description="Ask your administrator or HOD to link your student profile." />
  const sql = getSql()
  const [courseRows, recordRows] = await Promise.all([
    sql`select c.id, c.code, c.name, l.full_name as lecturer_name, l.staff_id
      from public.course_enrollments e
      join public.courses c on c.id = e.course_id
      left join public.lecturers l on l.id = c.lecturer_id
      where e.student_id = ${student.id} order by c.code asc`,
    sql`select student_id, session_id, status from public.attendance_records where student_id = ${student.id}`,
  ])
  const courses = courseRows
    .filter((row: any) => !/^(CS)?301$/i.test(String(row.code ?? '').trim()) && !/^data structures?$/i.test(String(row.name ?? '').trim()))
    .map((row: any) => ({ id: String(row.id), code: row.code, name: row.name, lecturerName: row.lecturer_name ?? 'Unassigned', staffId: row.staff_id ?? null }))
  const sessions = await loadSessionsForCourses(sql, courses.map((course) => course.id))
  const records = recordRows.map((row: any) => ({ studentId: student.id, sessionId: String(row.session_id), status: row.status }))

  return (
    <>
      <PageHeader eyebrow="Enrollment" title="My courses" description="The courses you are registered for this semester and how your attendance stands in each one." />
      {courses.length === 0 ? (
        <EmptyState title="You are not enrolled in any course yet" description="Your HOD or administrator can enroll you in courses." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {courses.map((course) => {
            const stats = computeStudentAttendance(sessions.filter((session) => session.courseId === course.id), records, student.id)
            return (
              <Card key={course.id}>
                <p className="text-[11px] font-bold uppercase tracking-[.14em] text-primary">{course.code}</p>
                <h2 className="mt-1 font-heading text-lg font-bold leading-tight">{course.name}</h2>
                <p className="mt-1 text-xs text-muted-foreground">{course.lecturerName}{course.staffId ? ` · ${course.staffId}` : ''}</p>
                <div className="mt-5 flex items-baseline justify-between">
                  <span className="tabular text-2xl font-bold">{stats.percentage === null ? '—' : `${stats.percentage}%`}</span>
                  <span className="text-xs text-muted-foreground">{stats.held ? `${stats.attended} of ${stats.held} sessions` : 'No sessions held yet'}</span>
                </div>
                <div className="mt-2"><ProgressBar value={stats.percentage} tone={toneFor(stats.percentage)} /></div>
                {stats.excused > 0 && <p className="mt-2 text-[11px] text-muted-foreground">{stats.excused} excused session{stats.excused === 1 ? '' : 's'} not counted.</p>}
              </Card>
            )
          })}
        </div>
      )}
    </>
  )
}
