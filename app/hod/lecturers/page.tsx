import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Lecturers' }

export default async function HodLecturersPage() {
  await requirePageRole('HOD')
  return (
    <>
      <PageHeader eyebrow="Department" title="Lecturers" description="Maintain lecturer records for your department and invite them to set their password." />
      <ResourceManager resource="lecturers" isAdmin={false} />
    </>
  )
}
