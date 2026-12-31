import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Courses' }

export default async function HodCoursesPage() {
  await requirePageRole('HOD')
  return (
    <>
      <PageHeader eyebrow="Department" title="Courses" description="Create the department's courses and assign each one to a lecturer in your department." />
      <ResourceManager resource="courses" isAdmin={false} />
    </>
  )
}
