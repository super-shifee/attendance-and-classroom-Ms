import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadTimetable } from '@/lib/data'
import { PageHeader } from '@/components/ui-kit'
import TimetableGrid from '@/components/timetable/timetable-grid'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timetable' }

export default async function LecturerTimetablePage() {
  const actor = await requirePageRole('LECTURER')
  const sql = getSql()
  const courseIds = actor.lecturer
    ? (await sql`select id from public.courses where lecturer_id = ${actor.lecturer.id}`).map((row: any) => String(row.id))
    : []
  const entries = await loadTimetable(sql, courseIds)
  return (
    <>
      <PageHeader eyebrow="Schedule" title="My timetable" description="Class slots for your assigned courses. Your HOD or administrator maintains the timetable." />
      <TimetableGrid entries={entries} />
    </>
  )
}
