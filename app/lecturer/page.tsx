import Link from 'next/link'
import { BookOpen, CalendarCheck2, ClipboardCheck, Megaphone, QrCode, Users } from 'lucide-react'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, StatCard, Td, Th } from '@/components/ui-kit'
import { loadCourseReports, loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Overview' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

function greeting() {
  const hour = new Date().getHours()
  return hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening'
}

export default async function LecturerDashboardPage() {
  const actor = await requirePageRole('LECTURER')
  if (!actor.lecturer) {
    return <EmptyState title="No lecturer record is linked to this account" description="Ask your administrator to link your lecturer profile, then sign in again." />
  }
  const sql = getSql()
  const courses = await loadCoursesForActor(sql, { role: 'LECTURER', lecturerId: actor.lecturer.id, departmentId: actor.departmentId })
  const [reports, recentSessions, announcementRows] = await Promise.all([
    loadCourseReports(sql, courses),
    sql`select s.id, s.starts_at, s.expires_at, s.status, c.code, c.name
      from public.attendance_sessions s join public.courses c on c.id = s.course_id
      where c.lecturer_id = ${actor.lecturer.id} order by s.starts_at desc limit 6`,
    sql`select count(*)::int as count from public.in_app_notifications where user_id = ${actor.user.id}`,
  ])
  const announcementCount = Number(announcementRows[0]?.count ?? 0)
  const distinctStudents = courses.reduce((total, course) => total + course.enrolled, 0)
  const sessionsHeld = reports.reduce((total, report) => total + report.sessionsHeld, 0)
  const weighted = reports.filter((report) => report.average !== null && report.enrolled > 0)
  const overall = weighted.length
    ? Math.round(weighted.reduce((total, report) => total + (report.average ?? 0) * report.enrolled, 0) / weighted.reduce((total, report) => total + report.enrolled, 0))
    : null

  return (
    <>
      <PageHeader
        eyebrow="Lecturer overview"
        title={`${greeting()}, ${actor.lecturer.fullName}`}
        description="Your courses, attendance health, and recent sessions at a glance."
        actions={
          <Link href="/lecturer/attendance" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
            <QrCode size={16} aria-hidden="true" /> Take attendance
          </Link>
        }
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="My courses" value={courses.length} hint={courses.map((course) => course.code).slice(0, 3).join(', ') || 'None assigned'} icon={<BookOpen size={16} />} />
        <StatCard label="Enrolled students" value={distinctStudents} hint="Across your courses (with repeats)" icon={<Users size={16} />} />
        <StatCard label="Sessions held" value={sessionsHeld} hint="Finalized sessions in your courses" icon={<CalendarCheck2 size={16} />} />
        <StatCard label="Average attendance" value={overall === null ? '—' : `${overall}%`} hint={overall === null ? 'No finalized sessions yet' : 'Weighted by course enrollment'} icon={<ClipboardCheck size={16} />} tone={overall !== null && overall < 75 ? 'warning' : 'success'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.25fr)_minmax(0,1fr)]">
        <Card title="Attendance by course" description="Open a course for its student-level roster.">
          {reports.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-5 text-sm text-muted-foreground">No courses are assigned to you yet.</p>
          ) : (
            <ul className="flex flex-col gap-4">
              {reports.map(({ course, average, enrolled, sessionsHeld: held, atRisk }) => (
                <li key={course.id}>
                  <div className="flex items-center justify-between gap-3">
                    <Link href={`/lecturer/courses/${course.id}`} className="min-w-0 hover:underline">
                      <p className="truncate text-sm font-bold">{course.code} · {course.name}</p>
                      <p className="text-xs text-muted-foreground">{enrolled} enrolled · {held} finalized session{held === 1 ? '' : 's'}{atRisk ? ` · ${atRisk} below 75%` : ''}</p>
                    </Link>
                    <p className="tabular shrink-0 text-sm font-bold">{average === null ? '—' : `${average}%`}</p>
                  </div>
                  <div className="mt-2"><ProgressBar value={average} tone={toneFor(average)} /></div>
                </li>
              ))}
            </ul>
          )}
        </Card>

        <Card title="Recent sessions" action={<Link href="/lecturer/reports" className="text-xs font-bold text-primary hover:underline">Reports</Link>} bodyClassName="p-0 sm:p-0">
          {recentSessions.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No attendance sessions yet. Start one from <span className="font-semibold">Take attendance</span>.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[420px] text-left">
                <thead><tr className="border-b border-border"><Th>Course</Th><Th>Started</Th><Th>Status</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {recentSessions.map((session: any) => {
                    const live = session.status === 'OPEN' && new Date(session.expires_at).getTime() > Date.now()
                    return (
                      <tr key={String(session.id)}>
                        <Td className="font-semibold">{session.code}</Td>
                        <Td className="whitespace-nowrap text-muted-foreground">{new Date(session.starts_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</Td>
                        <Td><Badge tone={live ? 'success' : session.status === 'CLOSED' ? 'neutral' : 'warning'}>{live ? 'OPEN' : session.status === 'OPEN' ? 'EXPIRED' : session.status}</Badge></Td>
                      </tr>
                    )
                  })}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>

      <Card title="Announcements" className="mt-6">
        <p className="flex items-center gap-3 text-sm text-muted-foreground">
          <Megaphone size={16} className="text-primary" aria-hidden="true" />
          You have {announcementCount} announcement{announcementCount === 1 ? '' : 's'} in your inbox.
          <Link href="/lecturer/announcements" className="ml-auto text-xs font-bold text-primary hover:underline">Post an announcement</Link>
        </p>
      </Card>
    </>
  )
}
