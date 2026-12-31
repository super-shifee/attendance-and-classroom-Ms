import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Badge, Card, EmptyState, PageHeader, StatCard, Td, Th } from '@/components/ui-kit'
import { BookOpen, GraduationCap, School, Users } from 'lucide-react'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Department' }

export default async function HodDepartmentPage() {
  const actor = await requirePageRole('HOD')
  if (!actor.departmentId) return <EmptyState title="Your HOD account is not linked to a department" description="Ask an administrator to assign you to a department." />
  const sql = getSql()
  const [[department], lecturerRows, courseRows] = await Promise.all([
    sql`select d.id, d.name, d.code, d.created_at from public.departments d where d.id = ${actor.departmentId} limit 1`,
    sql`select l.id, l.full_name, l.staff_id, l.campus, u.email, u.status, u.last_login_at
      from public.lecturers l join public.users u on u.id = l.user_id
      where l.department_id = ${actor.departmentId} order by l.full_name asc`,
    sql`select c.code, c.name, l.full_name as lecturer_name,
        (select count(*)::int from public.course_enrollments e where e.course_id = c.id) as enrolled
      from public.courses c left join public.lecturers l on l.id = c.lecturer_id
      where c.department_id = ${actor.departmentId} order by c.code asc`,
  ])
  if (!department) return <EmptyState title="Department not found" description="Ask an administrator to check your department assignment." />
  const courses = courseRows.filter((row: any) => !/^(CS)?301$/i.test(String(row.code ?? '').trim()) && !/^data structures?$/i.test(String(row.name ?? '').trim()))

  return (
    <>
      <PageHeader eyebrow="Department" title={department.name} description={`Department code ${department.code}. Only an administrator can rename the department or change its HOD.`} />
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label="Head of department" value={actor.user.name} hint={actor.user.email} icon={<Users size={16} />} />
        <StatCard label="Lecturers" value={lecturerRows.length} hint="With lecturer records" icon={<Users size={16} />} />
        <StatCard label="Courses" value={courses.length} hint="Active courses" icon={<BookOpen size={16} />} />
        <StatCard label="Classrooms" value={(await sql`select count(*)::int as count from public.classrooms where department_id = ${actor.departmentId}`)[0]?.count ?? 0} hint="Rooms owned by the department" icon={<School size={16} />} />
      </div>

      <div className="mt-6 grid gap-6 xl:grid-cols-2">
        <Card title="Lecturers" bodyClassName="p-0 sm:p-0">
          {lecturerRows.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No lecturers in this department yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead><tr className="border-b border-border"><Th>Name</Th><Th>Staff ID</Th><Th>Account</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {lecturerRows.map((lecturer: any) => (
                    <tr key={String(lecturer.id)}>
                      <Td><p className="font-semibold">{lecturer.full_name}</p><p className="text-xs text-muted-foreground">{lecturer.email}</p></Td>
                      <Td className="text-muted-foreground">{lecturer.staff_id}</Td>
                      <Td>{lecturer.status === 'DISABLED' ? <Badge tone="danger">Disabled</Badge> : lecturer.last_login_at ? <Badge tone="success">Active</Badge> : <Badge tone="warning">Pending activation</Badge>}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>

        <Card title="Courses" bodyClassName="p-0 sm:p-0">
          {courses.length === 0 ? <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No courses in this department yet.</p> : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[520px] text-left">
                <thead><tr className="border-b border-border"><Th>Course</Th><Th>Lecturer</Th><Th>Enrolled</Th></tr></thead>
                <tbody className="divide-y divide-border">
                  {courses.map((course: any) => (
                    <tr key={course.code}>
                      <Td><p className="font-semibold">{course.code}</p><p className="text-xs text-muted-foreground">{course.name}</p></Td>
                      <Td className="text-muted-foreground">{course.lecturer_name ?? 'Unassigned'}</Td>
                      <Td className="tabular">{course.enrolled}</Td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </Card>
      </div>
    </>
  )
}
