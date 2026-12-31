import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { EmptyState, PageHeader } from '@/components/ui-kit'
import AttendanceConsole from '@/components/attendance/attendance-console'
import { loadCoursesForActor } from '@/lib/data'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Take attendance' }

export default async function LecturerAttendancePage() {
  const actor = await requirePageRole('LECTURER')
  if (!actor.lecturer) return <EmptyState title="No lecturer record is linked to this account" description="Ask your administrator to link your lecturer profile." />
  const sql = getSql()
  const [courses, classrooms] = await Promise.all([
    loadCoursesForActor(sql, { role: 'LECTURER', lecturerId: actor.lecturer.id, departmentId: actor.departmentId }),
    actor.departmentId
      ? sql`select id, name, campus from public.classrooms where department_id = ${actor.departmentId} order by name asc`
      : sql`select id, name, campus from public.classrooms order by name asc`,
  ])
  return (
    <>
      <PageHeader eyebrow="Attendance" title="Take attendance" description="Open a session for one of your courses, show the QR code, and watch check-ins arrive live." />
      <AttendanceConsole
        courses={courses.map((course) => ({ id: course.id, code: course.code, name: course.name }))}
        classrooms={classrooms.map((room: any) => ({ id: String(room.id), name: room.name, campus: room.campus }))}
      />
    </>
  )
}
