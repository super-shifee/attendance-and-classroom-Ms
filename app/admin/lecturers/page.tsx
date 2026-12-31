import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Lecturers' }

export default async function AdminLecturersPage() {
  await requirePageRole('ADMIN')
  const departments = (await getSql()`select id, name, code from public.departments order by name asc`)
    .map((row: any) => ({ id: String(row.id), label: `${row.code} · ${row.name}` }))
  return (
    <>
      <PageHeader eyebrow="Directory" title="Lecturers" description="Every lecturer across all departments, with invite links for first sign-in or password reset." />
      <ResourceManager resource="lecturers" isAdmin departments={departments} />
    </>
  )
}
