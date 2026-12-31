import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Classrooms' }

export default async function AdminClassroomsPage() {
  await requirePageRole('ADMIN')
  const departments = (await getSql()`select id, name, code from public.departments order by name asc`)
    .map((row: any) => ({ id: String(row.id), label: `${row.code} · ${row.name}` }))
  return (
    <>
      <PageHeader eyebrow="Directory" title="Classrooms" description="Rooms across all departments with their coordinates and allowed check-in radius." />
      <ResourceManager resource="classrooms" isAdmin departments={departments} />
    </>
  )
}
