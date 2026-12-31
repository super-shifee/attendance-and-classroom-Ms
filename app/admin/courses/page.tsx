import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Courses' }

export default async function AdminCoursesPage() {
  await requirePageRole('ADMIN')
  const departments = (await getSql()`select id, name, code from public.departments order by name asc`)
    .map((row: any) => ({ id: String(row.id), label: `${row.code} · ${row.name}` }))
  return (
    <>
      <PageHeader eyebrow="Directory" title="Courses" description="All courses in every department. A course can only be assigned to a lecturer in its own department." />
      <ResourceManager resource="courses" isAdmin departments={departments} />
    </>
  )
}
