import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, StatCard, Td, Th } from '@/components/ui-kit'
import { computeStudentAttendance } from '@/lib/attendance-stats'
import { loadSessionsForCourses } from '@/lib/data'
import { CalendarCheck2, Clock3, ShieldAlert } from 'lucide-react'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My attendance' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function StudentAttendancePage() {
  const actor = await requirePageRole('STUDENT')
  const student = actor.student
  if (!student) return <EmptyState title="No student record is linked to this account" description="Ask your administrator or HOD to link your student profile." />
  const sql = getSql()
  const [courseRows, recordRows] = await Promise.all([
    sql`select c.id, c.code, c.name from public.course_enrollments e join public.courses c on c.id = e.course_id
      where e.student_id = ${student.id} order by c.code asc`,
    sql`select id, session_id, course_id, status, check_in_time from public.attendance_records
      where student_id = ${student.id} order by check_in_time desc`,
  ])
  const courses = courseRows
    .filter((row: any) => !/^(CS)?301$/i.test(String(row.code ?? '').trim()) && !/^data structures?$/i.test(String(row.name ?? '').trim()))
    .map((row: any) => ({ id: String(row.id), code: row.code, name: row.name }))
  const sessions = await loadSessionsForCourses(sql, courses.map((course) => course.id))
  const records = recordRows.map((row: any) => ({
    id: String(row.id), studentId: student.id, sessionId: String(row.session_id), courseId: String(row.course_id),
    status: row.status, checkInTime: new Date(row.check_in_time).toISOString(),
  }))
  const overall = computeStudentAttendance(sessions, records, student.id)

  return (
    <>
      <PageHeader eyebrow="Attendance" title="My attendance record" description="Every check-in recorded against your account, plus your percentage per course. Only you can see this page." />

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label="Overall attendance" value={overall.percentage === null ? '—' : `${overall.percentage}%`} hint={overall.held ? `${overall.attended} of ${overall.held} held sessions` : 'No finalized sessions yet'} icon={<CalendarCheck2 size={16} />} tone={overall.percentage !== null && overall.percentage < 75 ? 'warning' : 'success'} />
        <StatCard label="Attended" value={overall.attended} hint="Present or late" icon={<Clock3 size={16} />} />
        <StatCard label="Missed" value={overall.missed} hint={overall.excused ? `${overall.excused} excused not counted` : 'Absent or no record'} icon={<ShieldAlert size={16} />} tone={overall.missed > 0 ? 'warning' : 'default'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <Card title="Attendance by course">
          {courses.length === 0 ? <p className="text-sm text-muted-foreground">No enrolled courses.</p> : (
            <ul className="flex flex-col gap-4">
              {courses.map((course) => {
                const stats = computeStudentAttendance(sessions.filter((session) => session.courseId === course.id), records, student.id)
                return (
                  <li key={course.id}>
                    <div className="flex items-center justify-between gap-2 text-sm">
                      <span className="font-bold">{course.code}</span>
                      <span className="tabular font-bold">{stats.percentage === null ? '—' : `${stats.percentage}%`}</span>
                    </div>
                    <p className="mb-1.5 text-xs text-muted-foreground">{course.name}</p>
                    <ProgressBar value={stats.percentage} tone={toneFor(stats.percentage)} />
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title="Check-in history" bodyClassName="p-0 sm:p-0">
          {records.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No attendance recorded yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[560px] text-left">
                <thead><tr className="border-b border-border"><Th>Date &amp; time</Th><Th>Course</Th><Th>Status</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {records.map((record) => {
                    const course = courses.find((item) => item.id === record.courseId)
                    return (
                      <tr key={record.id}>
                        <Td className="whitespace-nowrap text-muted-foreground">{new Date(record.checkInTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Td>
                        <Td className="font-semibold">{course ? `${course.code} · ${course.name}` : 'Course'}</Td>
                        <Td><Badge tone={record.status === 'LATE' ? 'warning' : record.status === 'ABSENT' ? 'danger' : record.status === 'EXCUSED' ? 'neutral' : 'success'}>{record.status}</Badge></Td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
