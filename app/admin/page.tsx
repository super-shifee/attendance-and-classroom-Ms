import Link from 'next/link'
import { BookOpen, Building2, ShieldAlert, ShieldCheck, UserCheck, Users } from 'lucide-react'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, PageHeader, ProgressBar, StatCard, Td, Th } from '@/components/ui-kit'
import { loadCourseReports, loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Administration overview' }

const ROLE_LABEL: Record<string, string> = { ADMIN: 'Administrator', HOD: 'Head of Department', LECTURER: 'Lecturer', STUDENT: 'Student' }
const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function AdminPage() {
  const actor = await requirePageRole('ADMIN')
  const sql = getSql()
  const courses = await loadCoursesForActor(sql, { role: 'ADMIN' })
  const [reports, roleCounts, pending, recentLogins, departmentCount, classroomCount] = await Promise.all([
    loadCourseReports(sql, courses),
    sql`select role, count(*)::int as count from public.users group by role`,
    sql`select id, name, email, role, created_at from public.users where password_hash is null and status = 'ACTIVE' order by created_at asc limit 6`,
    sql`select id, name, email, role, last_login_at from public.users where last_login_at is not null order by last_login_at desc limit 6`,
    sql`select count(*)::int as count from public.departments`,
    sql`select count(*)::int as count from public.classrooms`,
  ])
  const countFor = (role: string) => roleCounts.find((row: any) => row.role === role)?.count ?? 0
  const weighted = reports.filter((report) => report.average !== null && report.enrolled > 0)
  const overall = weighted.length
    ? Math.round(weighted.reduce((total, report) => total + (report.average ?? 0) * report.enrolled, 0) / weighted.reduce((total, report) => total + report.enrolled, 0))
    : null
  const totalPending = (await sql`select count(*)::int as count from public.users where password_hash is null and status = 'ACTIVE'`)[0]?.count ?? 0

  return (
    <>
      <PageHeader
        eyebrow="Administration"
        title={`Welcome, ${actor.user.name.split(/\s+/)[0]}`}
        description="Every department, account, and course in Attendly. Provision people here and issue invite links so they choose their own password."
        actions={<Link href="/admin/accounts" className="inline-flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90"><ShieldCheck size={16} aria-hidden="true" /> Manage accounts</Link>}
      />

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Departments" value={departmentCount[0]?.count ?? 0} hint={`${countFor('HOD')} head${countFor('HOD') === 1 ? '' : 's'} of department`} icon={<Building2 size={16} />} />
        <StatCard label="Students" value={countFor('STUDENT')} hint={`${countFor('LECTURER')} lecturers · ${countFor('ADMIN')} admins`} icon={<Users size={16} />} />
        <StatCard label="Courses" value={courses.length} hint={`${classroomCount[0]?.count ?? 0} classroom${(classroomCount[0]?.count ?? 0) === 1 ? '' : 's'}`} icon={<BookOpen size={16} />} />
        <StatCard label="Pending activation" value={totalPending} hint="Accounts that have not set a password yet" icon={<ShieldAlert size={16} />} tone={totalPending > 0 ? 'warning' : 'default'} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-[minmax(0,1.3fr)_minmax(0,1fr)]">
        <Card title="Attendance by course" description="Finalized sessions across every department." action={<Link href="/admin/courses" className="text-xs font-bold text-primary hover:underline">All courses</Link>}>
          <div className="mb-4 flex items-center gap-3 rounded-xl bg-muted px-4 py-3">
            <UserCheck size={17} className="text-primary" aria-hidden="true" />
            <span className="text-sm font-semibold">Campus-wide average</span>
            <span className="tabular ml-auto text-sm font-bold">{overall === null ? '—' : `${overall}%`}</span>
            <div className="hidden w-32 sm:block"><ProgressBar value={overall} tone={toneFor(overall)} /></div>
          </div>
          {reports.length === 0 ? <p className="text-sm text-muted-foreground">No courses yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead><tr className="border-b border-border"><Th>Course</Th><Th>Lecturer</Th><Th>Enrolled</Th><Th>Attendance</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {reports.map(({ course, average, enrolled }) => (
                    <tr key={course.id}>
                      <Td><Link href={`/admin/courses/${course.id}`} className="font-bold hover:underline">{course.code}</Link><p className="text-xs text-muted-foreground">{course.name}</p></Td>
                      <Td className="text-muted-foreground">{course.lecturerName}</Td>
                      <Td className="tabular">{enrolled}</Td>
                      <Td className="tabular font-bold">{average === null ? '—' : `${average}%`}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <div className="flex flex-col gap-6">
          <Card title="Pending activation" description="Accounts without a password yet." action={<Link href="/admin/accounts" className="text-xs font-bold text-primary hover:underline">Open</Link>}>
            {pending.length === 0 ? <p className="text-sm text-muted-foreground">Every active account has a password.</p> : (
              <ul className="flex flex-col gap-2.5">
                {pending.map((user: any) => (
                  <li key={String(user.id)} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div>
                    <Badge tone="warning">{ROLE_LABEL[user.role] ?? user.role}</Badge>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card title="Recent sign-ins">
            {recentLogins.length === 0 ? <p className="text-sm text-muted-foreground">No sign-ins recorded yet.</p> : (
              <ul className="flex flex-col gap-2.5">
                {recentLogins.map((user: any) => (
                  <li key={String(user.id)} className="flex items-center justify-between gap-3 text-sm">
                    <div className="min-w-0"><p className="truncate font-semibold">{user.name}</p><p className="truncate text-xs text-muted-foreground">{user.email}</p></div>
                    <span className="shrink-0 text-xs text-muted-foreground">{new Date(user.last_login_at).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}</span>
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
