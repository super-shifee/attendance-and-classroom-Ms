import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadCoursesForActor } from '@/lib/data'
import { PageHeader } from '@/components/ui-kit'
import TimetableManager from '@/components/timetable/timetable-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timetable' }

export default async function AdminTimetablePage() {
  await requirePageRole('ADMIN')
  const sql = getSql()
  const [courses, classrooms] = await Promise.all([
    loadCoursesForActor(sql, { role: 'ADMIN' }),
    sql`select id, name, campus from public.classrooms order by name asc`,
  ])
  return (
    <>
      <PageHeader eyebrow="Scheduling" title="Timetable" description="Add or remove weekly class slots for any course in any department." />
      <TimetableManager
        courses={courses.map((course) => ({ id: course.id, code: course.code, name: course.name }))}
        classrooms={classrooms.map((room: any) => ({ id: String(room.id), name: room.name, campus: room.campus }))}
      />
    </>
  )
}
