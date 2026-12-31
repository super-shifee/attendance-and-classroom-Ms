import Link from 'next/link'
import { ArrowRight, Users } from 'lucide-react'
import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { EmptyState, PageHeader, ProgressBar } from '@/components/ui-kit'
import { loadCourseReports, loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'My courses' }

const toneFor = (value: number | null): 'primary' | 'success' | 'warning' | 'danger' =>
  value === null ? 'primary' : value >= 75 ? 'success' : value >= 50 ? 'warning' : 'danger'

export default async function LecturerCoursesPage() {
  const actor = await requirePageRole('LECTURER')
  if (!actor.lecturer) return <EmptyState title="No lecturer record is linked to this account" description="Ask your administrator to link your lecturer profile." />
  const sql = getSql()
  const courses = await loadCoursesForActor(sql, { role: 'LECTURER', lecturerId: actor.lecturer.id, departmentId: actor.departmentId })
  const reports = await loadCourseReports(sql, courses)

  return (
    <>
      <PageHeader eyebrow="Teaching" title="My courses" description="The courses assigned to you, with enrollment and attendance health." />
      {reports.length === 0 ? (
        <EmptyState title="No courses are assigned to you yet" description="Your HOD or administrator assigns courses to lecturers." />
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {reports.map(({ course, average, enrolled, sessionsHeld }) => (
            <article key={course.id} className="flex flex-col rounded-2xl border border-border bg-card p-5">
              <p className="text-[11px] font-bold uppercase tracking-[.14em] text-primary">{course.code}</p>
              <h2 className="mt-1 font-heading text-lg font-bold leading-tight">{course.name}</h2>
              <div className="mt-4 flex items-center justify-between text-sm">
                <span className="flex items-center gap-1.5 text-muted-foreground"><Users size={14} aria-hidden="true" /> {enrolled} enrolled</span>
                <span className="tabular font-bold">{average === null ? '—' : `${average}%`}</span>
              </div>
              <div className="mt-2"><ProgressBar value={average} tone={toneFor(average)} /></div>
              <p className="mt-2 text-[11px] text-muted-foreground">{sessionsHeld} finalized session{sessionsHeld === 1 ? '' : 's'}</p>
              <Link href={`/lecturer/courses/${course.id}`} className="mt-5 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline">
                Open course <ArrowRight size={14} aria-hidden="true" />
              </Link>
            </article>
          ))}
        </div>
      )}
    </>
  )
}
