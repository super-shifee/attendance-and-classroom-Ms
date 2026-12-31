import Link from 'next/link'
import { BookOpen, GraduationCap, Megaphone, School, TrendingUp, Users } from 'lucide-react'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Card, EmptyState, PageHeader, ProgressBar, StatCard, Td, Th, Badge } from '@/components/ui-kit'
import { loadAnnouncementsForUser, loadCourseReports, loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Department overview' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function HodDashboardPage() {
  const actor = await requirePageRole('HOD')
  if (!actor.departmentId) {
    return <EmptyState title="Your HOD account is not linked to a department" description="Ask an administrator to assign you to a department." />
  }
  const sql = getSql()
  const [department] = await sql`select id, name, code from public.departments where id = ${actor.departmentId} limit 1`
  const courses = await loadCoursesForActor(sql, { role: 'HOD', departmentId: actor.departmentId })
  const [reports, lecturerCount, studentCount, classroomCount, inbox] = await Promise.all([
    loadCourseReports(sql, courses),
    sql`select count(*)::int as count from public.lecturers where department_id = ${actor.departmentId}`,
    sql`select count(*)::int as count from public.students where department_id = ${actor.departmentId}`,
    sql`select count(*)::int as count from public.classrooms where department_id = ${actor.departmentId}`,
    loadAnnouncementsForUser(sql, { id: actor.user.id }),
  ])
  const sessionsHeld = reports.reduce((total, report) => total + report.sessionsHeld, 0)
  const weighted = reports.filter((report) => report.average !== null && report.enrolled > 0)
  const overall = weighted.length
    ? Math.round(weighted.reduce((total, report) => total + (report.average ?? 0) * report.enrolled, 0) / weighted.reduce((total, report) => total + report.enrolled, 0))
    : null
  const atRisk = reports.reduce((total, report) => total + report.atRisk, 0)

  return (
    <>
      <PageHeader
        eyebrow={department ? `${department.code} · ${department.name}` : 'Department'}
        title="Department overview"
        description="People, courses, and attendance health across your department. Everything here is scoped to your department only."
        actions={<Link href="/hod/reports" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"><TrendingUp size={16} aria-hidden="true" /> Department reports</Link>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Students" value={studentCount[0]?.count ?? 0} hint="In your department" icon={<GraduationCap size={16} />} />
        <StatCard label="Lecturers" value={lecturerCount[0]?.count ?? 0} hint="Teaching in your department" icon={<Users size={16} />} />
        <StatCard label="Courses" value={courses.length} hint={`${classroomCount[0]?.count ?? 0} classroom${(classroomCount[0]?.count ?? 0) === 1 ? '' : 's'}`} icon={<BookOpen size={16} />} />
        <StatCard label="Average attendance" value={overall === null ? '—' : `${overall}%`} hint={sessionsHeld ? `${sessionsHeld} finalized sessions · ${atRisk} below 75%` : 'No finalized sessions yet'} icon={<TrendingUp size={16} />} tone={overall !== null && overall < 75 ? 'warning' : 'success'} />
      </div>

      <div className="mt-6 grid gap-6 lg:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Courses in your department" action={<Link href="/hod/courses" className="text-xs font-bold text-primary hover:underline">Manage courses</Link>}>
          {reports.length === 0 ? (
            <p className="rounded-xl bg-muted px-4 py-5 text-sm text-muted-foreground">No courses exist in this department yet.</p>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead><tr className="border-b border-border"><Th>Course</Th><Th>Lecturer</Th><Th>Enrolled</Th><Th>Attendance</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {reports.map(({ course, average, enrolled }) => (
                    <tr key={course.id}>
                      <Td>
                        <Link href={`/hod/courses/${course.id}`} className="font-bold hover:underline">{course.code}</Link>
                        <p className="text-xs text-muted-foreground">{course.name}</p>
                      </Td>
                      <Td className="text-muted-foreground">{course.lecturerName}</Td>
                      <Td className="tabular">{enrolled}</Td>
                      <Td>
                        <div className="flex items-center gap-2">
                          <span className="tabular w-10 text-xs font-bold">{average === null ? '—' : `${average}%`}</span>
                          <div className="w-20"><ProgressBar value={average} tone={toneFor(average)} /></div>
                        </div>
                      </Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="Quick actions">
            <div className="grid grid-cols-2 gap-2">
              <Link href="/hod/students" className="rounded-xl border border-border p-3 text-sm font-bold hover:bg-accent"><GraduationCap size={17} className="mb-2 text-primary" aria-hidden="true" />Students</Link>
              <Link href="/hod/lecturers" className="rounded-xl border border-border p-3 text-sm font-bold hover:bg-accent"><Users size={17} className="mb-2 text-primary" aria-hidden="true" />Lecturers</Link>
              <Link href="/hod/classrooms" className="rounded-xl border border-border p-3 text-sm font-bold hover:bg-accent"><School size={17} className="mb-2 text-primary" aria-hidden="true" />Classrooms</Link>
              <Link href="/hod/announcements" className="rounded-xl border border-border p-3 text-sm font-bold hover:bg-accent"><Megaphone size={17} className="mb-2 text-primary" aria-hidden="true" />Announce</Link>
            </div>
          </Card>
          <Card title="Recent announcements" action={<Link href="/hod/announcements" className="text-xs font-bold text-primary hover:underline">Open</Link>}>
            {inbox.length === 0 ? (
              <p className="text-sm text-muted-foreground">No announcements for your department yet.</p>
            ) : (
              <ul className="flex flex-col gap-3">
                {inbox.slice(0, 3).map((item) => (
                  <li key={item.id} className="rounded-xl border border-border p-3">
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold">{item.title}</p>
                      {item.courseCode && <Badge tone="neutral">{item.courseCode}</Badge>}
                    </div>
                    <p className="mt-1 line-clamp-2 text-xs leading-5 text-muted-foreground">{item.message}</p>
                    <p className="mt-2 text-[11px] text-muted-foreground">{item.authorName} · {new Date(item.createdAt).toLocaleDateString()}</p>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      </div>
    </>
  )
}
