import Link from 'next/link'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, ProgressBar, Td, Th } from '@/components/ui-kit'
import { loadCourseReports, loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Reports' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function LecturerReportsPage() {
  const actor = await requirePageRole('LECTURER')
  if (!actor.lecturer) return <EmptyState title="No lecturer record is linked to this account" description="Ask your administrator to link your lecturer profile." />
  const sql = getSql()
  const courses = await loadCoursesForActor(sql, { role: 'LECTURER', lecturerId: actor.lecturer.id, departmentId: actor.departmentId })
  const reports = await loadCourseReports(sql, courses)

  return (
    <>
      <PageHeader
        eyebrow="Insights"
        title="Attendance reports"
        description="Finalized sessions only. Present and late count as attended; excused sessions are left out of the total; a missing record counts as missed."
      />
      {reports.length === 0 ? (
        <EmptyState title="No courses to report on yet" description="Reports appear once courses are assigned to you." />
      ) : (
        <>
          <Card bodyClassName="p-0 sm:p-0" className="hidden md:block">
            <div className="overflow-x-auto">
              <table className="w-full min-w-[720px] text-left">
                <thead>
                  <tr className="border-b border-border">
                    <Th>Course</Th><Th>Enrolled</Th><Th>Finalized sessions</Th><Th>Average attendance</Th><Th>Below 75%</Th><Th> </Th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border">
                  {reports.map(({ course, enrolled, sessionsHeld, average, atRisk }) => (
                    <tr key={course.id}>
                      <Td>
                        <p className="font-bold">{course.code}</p>
                        <p className="text-xs text-muted-foreground">{course.name}</p>
                      </Td>
                      <Td className="tabular">{enrolled}</Td>
                      <Td className="tabular">{sessionsHeld}</Td>
                      <Td>
                        <div className="flex items-center gap-3">
                          <span className="tabular w-12 font-bold">{average === null ? '—' : `${average}%`}</span>
                          <div className="w-28"><ProgressBar value={average} tone={toneFor(average)} /></div>
                        </div>
                      </Td>
                      <Td>{atRisk ? <Badge tone="warning">{atRisk} student{atRisk === 1 ? '' : 's'}</Badge> : <Badge tone="success">None</Badge>}</Td>
                      <Td><Link href={`/lecturer/courses/${course.id}`} className="text-xs font-bold text-primary hover:underline">Details</Link></Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          <div className="flex flex-col gap-4 md:hidden">
            {reports.map(({ course, enrolled, sessionsHeld, average, atRisk }) => (
              <Card key={course.id} title={`${course.code} · ${course.name}`}>
                <div className="flex items-center justify-between text-sm">
                  <span className="text-muted-foreground">{enrolled} enrolled · {sessionsHeld} finalized</span>
                  <span className="tabular font-bold">{average === null ? '—' : `${average}%`}</span>
                </div>
                <div className="mt-2"><ProgressBar value={average} tone={toneFor(average)} /></div>
                <p className="mt-3 text-xs text-muted-foreground">{atRisk ? `${atRisk} student${atRisk === 1 ? '' : 's'} below 75% attendance` : 'No students below 75% attendance'}</p>
                <Link href={`/lecturer/courses/${course.id}`} className="mt-3 inline-block text-xs font-bold text-primary hover:underline">Open course details</Link>
              </Card>
            ))}
          </div>
        </>
      )}
    </>
  )
}
