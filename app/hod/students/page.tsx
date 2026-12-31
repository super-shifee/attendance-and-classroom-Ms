import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import ResourceManager from '@/components/manage/resource-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Students' }

export default async function HodStudentsPage() {
  await requirePageRole('HOD')
  return (
    <>
      <PageHeader eyebrow="Department" title="Students" description="Add, edit, and enroll students in your department. Issue a single-use invite link so each student sets their own password." />
      <ResourceManager resource="students" isAdmin={false} />
    </>
  )
}
