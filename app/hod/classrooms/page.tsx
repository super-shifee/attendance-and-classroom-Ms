import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Classrooms' }

export default async function HodClassroomsPage() {
  await requirePageRole('HOD')
  return (
    <>
      <PageHeader eyebrow="Department" title="Classrooms" description="Rooms your department uses for attendance sessions, with coordinates and the allowed radius." />
      <ResourceManager resource="classrooms" isAdmin={false} />
    </>
  )
}
