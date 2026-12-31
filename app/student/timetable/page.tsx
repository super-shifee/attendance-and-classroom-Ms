import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadTimetable } from '@/lib/data'
import { PageHeader } from '@/components/ui-kit'
import TimetableGrid from '@/components/timetable/timetable-grid'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timetable' }

export default async function StudentTimetablePage() {
  const actor = await requirePageRole('STUDENT')
  const sql = getSql()
  const courseIds = actor.student
    ? (await sql`select course_id from public.course_enrollments where student_id = ${actor.student.id}`).map((row: any) => String(row.course_id))
    : []
  const entries = await loadTimetable(sql, courseIds)
  return (
    <>
      <PageHeader eyebrow="Schedule" title="Weekly timetable" description="Class times and rooms for the courses you are enrolled in." />
      <TimetableGrid entries={entries} />
    </>
  )
}
