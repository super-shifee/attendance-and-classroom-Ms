import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import ProfilePageContent from '@/components/account/profile-card'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Profile' }

export default async function LecturerProfilePage() {
  const actor = await requirePageRole('LECTURER')
  let departmentName: string | null = null
  if (actor.departmentId) {
    const [department] = await getSql()`select name from public.departments where id = ${actor.departmentId} limit 1`
    departmentName = department?.name ?? null
  }
  return <ProfilePageContent actor={actor} departmentName={departmentName} />
}
