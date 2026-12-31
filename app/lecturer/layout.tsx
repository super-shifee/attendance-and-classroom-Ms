import AppShell from '@/components/layout/app-shell'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function LecturerLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageRole('LECTURER')
  return <AppShell role="LECTURER" user={{ name: actor.lecturer?.fullName ?? actor.user.name, email: actor.user.email }}>{children}</AppShell>
}
