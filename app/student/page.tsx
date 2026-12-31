import Link from 'next/link'
import { BookOpen, CalendarClock, ClipboardCheck, Megaphone, TrendingUp } from 'lucide-react'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, StatCard, Td, Th } from '@/components/ui-kit'
import { computeStudentAttendance } from '@/lib/attendance-stats'
import { loadAnnouncementsForUser, loadSessionsForCourses } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Overview' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function StudentDashboardPage() {
  const actor = await requirePageRole('STUDENT')
  const student = actor.student
  if (!student) {
    return <EmptyState title="No student record is linked to this account" description="Ask your administrator or HOD to link your student profile, then sign in again." />
  }
  const sql = getSql()
  const [courseRows, recordRows, announcementRows] = await Promise.all([
    sql`select c.id, c.code, c.name, l.full_name as lecturer_name
      from public.course_enrollments e
      join public.courses c on c.id = e.course_id
      left join public.lecturers l on l.id = c.lecturer_id
      where e.student_id = ${student.id}
      order by c.code asc`,
    sql`select id, session_id, course_id, status, check_in_time
      from public.attendance_records where student_id = ${student.id}
      order by check_in_time desc`,
    loadAnnouncementsForUser(sql, { id: actor.user.id, studentId: student.id }),
  ])
  const courses = courseRows
    .filter((row: any) => !/^(CS)?301$/i.test(String(row.code ?? '').trim()) && !/^data structures?$/i.test(String(row.name ?? '').trim()))
    .map((row: any) => ({ id: String(row.id), code: row.code, name: row.name, lecturerName: row.lecturer_name ?? 'Unassigned' }))
  const sessions = await loadSessionsForCourses(sql, courses.map((course) => course.id))
  const records = recordRows.map((row: any) => ({
    id: String(row.id),
    studentId: student.id,
    sessionId: String(row.session_id),
    courseId: String(row.course_id),
    status: row.status,
    checkInTime: new Date(row.check_in_time).toISOString(),
  }))
  const overall = computeStudentAttendance(sessions, records, student.id)
  const now = Date.now()
  const openSessions = sessions.filter((session) =>
    session.status === 'OPEN' && new Date(session.startsAt).getTime() <= now && new Date(session.expiresAt).getTime() > now)

  return (
    <>
      <PageHeader
        eyebrow="Student overview"
        title={`Welcome back, ${student.fullName.split(/\s+/)[0]}`}
        description={`${student.ugr} · your attendance, courses, and announcements in one place.`}
      />

      {openSessions.length > 0 && (
        <div className="mb-6 flex flex-col gap-3 rounded-2xl border border-primary/25 bg-secondary p-4 text-secondary-foreground sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-3">
            <CalendarClock size={20} className="mt-0.5 shrink-0" aria-hidden="true" />
            <div>
              <p className="text-sm font-bold">Attendance is open right now</p>
              <p className="text-xs opacity-80">
                {openSessions.map((session) => courses.find((course) => course.id === session.courseId)?.code).filter(Boolean).join(', ')} — scan the QR code in class before it closes.
              </p>
            </div>
          </div>
          <Link href="/student/qr" className="inline-flex h-10 shrink-0 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
            Open QR check-in
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Overall attendance" value={overall.percentage === null ? '—' : `${overall.percentage}%`} hint={overall.held ? `${overall.attended} of ${overall.held} held sessions attended` : 'No finalized sessions yet'} icon={<TrendingUp size={16} />} tone={overall.percentage !== null && overall.percentage < 75 ? 'warning' : 'success'} />
        <StatCard label="Sessions attended" value={overall.attended} hint={overall.excused ? `${overall.excused} excused (not counted)` : 'Present or late'} icon={<ClipboardCheck size={16} />} />
        <StatCard label="Enrolled courses" value={courses.length} hint={courses.map((course) => course.code).slice(0, 3).join(', ') || 'None yet'} icon={<BookOpen size={16} />} />
        <StatCard label="Announcements" value={announcementRows.length} hint="From your lecturers and department" icon={<Megaphone size={16} />} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card title="Attendance by course" description="Present and late count as attended; excused sessions are left out of the total.">
          {courses.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-5 text-sm text-muted-foreground">You are not enrolled in any course yet.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {courses.map((course) => {
                const stats = computeStudentAttendance(sessions.filter((session) => session.courseId === course.id), records, student.id)
                return (
                  <li key={course.id}>
                    <div className="flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="truncate text-sm font-bold">{course.code} · {course.name}</p>
                        <p className="text-xs text-muted-foreground">{course.lecturerName}</p>
                      </div>
                      <div className="text-right">
                        <p className="tabular text-sm font-bold">{stats.percentage === null ? '—' : `${stats.percentage}%`}</p>
                        <p className="text-[11px] text-muted-foreground">{stats.attended}/{stats.held} attended</p>
                      </div>
                    </div>
                    <div className="mt-2"><ProgressBar value={stats.percentage} tone={toneFor(stats.percentage)} /></div>
                  </li>
                )
              })}
            </ul>
          )}
        </Card>

        <Card title="Latest announcements" action={<Link href="/student/announcements" className="text-xs font-bold text-primary hover:underline">View all</Link>}>
          {announcementRows.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-5 text-sm text-muted-foreground">No announcements yet.</p>
          ) : (
            <ul className="flex flex-col gap-3">
              {announcementRows.slice(0, 3).map((item) => (
                <li key={item.id} className="rounded-xl border border-border p-3">
                  <p className="text-sm font-bold">{item.title}</p>
                  <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.message}</p>
                  <p className="mt-2 text-[11px] text-muted-foreground">{item.authorName} · {new Date(item.createdAt).toLocaleDateString()}</p>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>

      <Card title="Recent check-ins" className="mt-6" action={<Link href="/student/attendance" className="text-xs font-bold text-primary hover:underline">Full history</Link>} bodyClassName="p-0 sm:p-0">
        {records.length === 0 ? (
          <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No attendance recorded yet. Scan your lecturer&apos;s QR code during class.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[560px] text-left">
              <thead><tr className="border-b border-border"><Th>Course</Th><Th>Checked in</Th><Th>Status</Th></tr></thead>
              <tbody className="divide-y divide-border">
                {records.slice(0, 5).map((record) => {
                  const course = courses.find((item) => item.id === record.courseId)
                  return (
                    <tr key={record.id}>
                      <Td className="font-semibold">{course ? `${course.code} · ${course.name}` : 'Course'}</Td>
                      <Td className="text-muted-foreground">{new Date(record.checkInTime).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Td>
                      <Td><Badge tone={record.status === 'LATE' ? 'warning' : record.status === 'ABSENT' ? 'danger' : record.status === 'EXCUSED' ? 'neutral' : 'success'}>{record.status}</Badge></Td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </Card>
    </>
  )
}
