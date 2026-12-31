import { requirePageRole } from '@/lib/auth/guards'
import ProfilePageContent from '@/components/account/profile-card'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Profile' }

export default async function AdminProfilePage() {
  const actor = await requirePageRole('ADMIN')
  return <ProfilePageContent actor={actor} departmentName={null} />
}
