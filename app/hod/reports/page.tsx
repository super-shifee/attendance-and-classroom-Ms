import Link from 'next/link'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, StatCard, Td, Th } from '@/components/ui-kit'
import { loadCourseReports, loadCoursesForActor } from '@/lib/data'
import { Users } from 'lucide-react'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Reports' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function HodReportsPage() {
  const actor = await requirePageRole('HOD')
  if (!actor.departmentId) return <EmptyState title="Your HOD account is not linked to a department" description="Ask an administrator to assign you to a department." />
  const sql = getSql()
  const courses = await loadCoursesForActor(sql, { role: 'HOD', departmentId: actor.departmentId })
  const reports = await loadCourseReports(sql, courses)
  const totalStudents = reports.reduce((total, report) => total + report.enrolled, 0)
  const totalAtRisk = reports.reduce((total, report) => total + report.atRisk, 0)
  const totalSessions = reports.reduce((total, report) => total + report.sessionsHeld, 0)
  const weighted = reports.filter((report) => report.average !== null && report.enrolled > 0)
  const overall = weighted.length
    ? Math.round(weighted.reduce((total, report) => total + (report.average ?? 0) * report.enrolled, 0) / weighted.reduce((total, report) => total + report.enrolled, 0))
    : null

  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Department attendance report"
        description="Finalized sessions only. Present and late count as attended; excused sessions are excluded; a missing record counts as missed."
      />
      <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Courses" value={reports.length} hint="In your department" />
        <StatCard label="Finalized sessions" value={totalSessions} hint="Across all department courses" />
        <StatCard label="Department average" value={overall === null ? '—' : `${overall}%`} hint="Weighted by enrollment" tone={overall !== null && overall < 75 ? 'warning' : 'success'} />
        <StatCard label="Students below 75%" value={totalAtRisk} hint={`Out of ${totalStudents} course enrollments`} icon={<Users size={16} />} tone={totalAtRisk > 0 ? 'warning' : 'default'} />
      </div>

      {reports.length === 0 ? (
        <EmptyState title="No courses in your department yet" description="Create courses first, then reports will appear here." />
      ) : (
        <>
          <Card bodyClassName="p-0 sm:p-0" className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[760px] text-left">
                <thead><tr className="border-b border-border"><Th>Course</Th><Th>Lecturer</Th><Th>Enrolled</Th><Th>Sessions</Th><Th>Average</Th><Th>Below 75%</Th><Th> </Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {reports.map(({ course, average, enrolled, sessionsHeld, atRisk }) => (
                    <tr key={course.id}>
                      <Td><p className="font-bold">{course.code}</p><p className="text-xs text-muted-foreground">{course.name}</p></Td>
                      <Td className="text-muted-foreground">{course.lecturerName}</Td>
                      <Td className="tabular">{enrolled}</Td>
                      <Td className="tabular">{sessionsHeld}</Td>
                      <Td>
                        <div className="flex items-center gap-3">
                          <span className="tabular w-12 font-bold">{average === null ? '—' : `${average}%`}</span>
                          <div className="w-24"><ProgressBar value={average} tone={toneFor(average)} /></div>
                        </div>
                      </Td>
                      <Td>{atRisk ? <Badge tone="warning">{atRisk} student{atRisk === 1 ? '' : 's'}</Badge> : <Badge tone="success">None</Badge>}</Td>
                      <Td><Link href={`/hod/courses/${course.id}`} className="text-xs font-bold text-primary hover:underline">Details</Link></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-col gap-4 md:hidden">
            {reports.map(({ course, average, enrolled, sessionsHeld, atRisk }) => (
              <Card key={course.id} title={`${course.code} · ${course.name}`}>
                <p className="text-xs text-muted-foreground">{course.lecturerName} · {enrolled} enrolled · {sessionsHeld} finalized</p>
                <div className="mt-3 flex items-center justify-between text-sm">
                  <span className="font-bold">{average === null ? '—' : `${average}%`} average</span>
                  <span className="text-xs text-muted-foreground">{atRisk} below 75%</span>
                </div>
                <div className="mt-2"><ProgressBar value={average} tone={toneFor(average)} /></div>
                <Link href={`/hod/courses/${course.id}`} className="mt-3 inline-block text-xs font-bold text-primary hover:underline">Open course details</Link>
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  )
}
