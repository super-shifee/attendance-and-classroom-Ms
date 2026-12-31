import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadCoursesForActor } from '@/lib/data'
import { PageHeader } from '@/components/ui-kit'
import TimetableManager from '@/components/timetable/timetable-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Timetable' }

export default async function HodTimetablePage() {
  const actor = await requirePageRole('HOD')
  const sql = getSql()
  const [courses, classrooms] = await Promise.all([
    loadCoursesForActor(sql, { role: 'HOD', departmentId: actor.departmentId }),
    actor.departmentId
      ? sql`select id, name, campus from public.classrooms where department_id = ${actor.departmentId} order by name asc`
      : sql`select id, name, campus from public.classrooms order by name asc`,
  ])
  return (
    <>
      <PageHeader eyebrow="Department" title="Timetable" description="Schedule weekly class slots for your department's courses. Students and lecturers see them immediately." />
      <TimetableManager
        courses={courses.map((course) => ({ id: course.id, code: course.code, name: course.name }))}
        classrooms={classrooms.map((room: any) => ({ id: String(room.id), name: room.name, campus: room.campus }))}
      />
    </>
  )
}
