import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { Card, EmptyState, PageHeader, StatCard, Td, Th } from '@/components/ui-kit'
import { Users } from 'lucide-react'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Students' }

export default async function LecturerStudentsPage() {
  const actor = await requirePageRole('LECTURER')
  if (!actor.lecturer) return <EmptyState title="No lecturer record is linked to this account" description="Ask your administrator to link your lecturer profile." />
  const sql = getSql()
  const rows = await sql`select s.id, s.full_name, s.ugr, s.department,
      string_agg(c.code || ' · ' || c.name, ', ' order by c.code) as courses
    from public.course_enrollments e
    join public.courses c on c.id = e.course_id
    join public.students s on s.id = e.student_id
    where c.lecturer_id = ${actor.lecturer.id}
      and not (upper(c.code) in ('CS301', '301') or lower(c.name) in ('data structures', 'data structure'))
    group by s.id, s.full_name, s.ugr, s.department
    order by s.full_name asc`

  return (
    <>
      <PageHeader eyebrow="Roster" title="Students in my courses" description="Read-only list of every student enrolled in a course assigned to you." />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <StatCard label="Students" value={rows.length} hint="Distinct students across your courses" icon={<Users size={16} />} />
        <StatCard label="Courses" value={new Set(rows.flatMap((row: any) => String(row.courses ?? '').split(', '))).size} hint="Courses with at least one enrolled student" />
      </div>
      {rows.length === 0 ? (
        <EmptyState title="No students enrolled yet" description="Students enrolled in your courses will appear here." />
      ) : (
        <Card bodyClassName="p-0 sm:p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[720px] text-left">
              <thead><tr className="border-b border-border"><Th>Student</Th><Th>UGR</Th><Th>Department</Th><Th>Courses</Th></tr></thead>
              <tbody className="divide-y divide-border">
                {rows.map((row: any) => (
                  <tr key={String(row.id)}>
                    <Td className="font-semibold">{row.full_name}</Td>
                    <Td className="text-muted-foreground">{row.ugr}</Td>
                    <Td className="text-muted-foreground">{row.department}</Td>
                    <Td className="text-muted-foreground">{row.courses}</Td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Card>
      )}
    </>
  )
}
