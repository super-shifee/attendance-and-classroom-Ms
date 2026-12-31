import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Students' }

export default async function AdminStudentsPage() {
  await requirePageRole('ADMIN')
  const departments = (await getSql()`select id, name, code from public.departments order by name asc`)
    .map((row: any) => ({ id: String(row.id), label: `${row.code} · ${row.name}` }))
  return (
    <>
      <PageHeader eyebrow="Directory" title="Students" description="Every student across all departments. Pick a department first; courses are limited to that department." />
      <ResourceManager resource="students" isAdmin departments={departments} />
    </>
  )
}
