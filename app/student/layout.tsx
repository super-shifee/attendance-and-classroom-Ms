import AppShell from '@/components/layout/app-shell'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function StudentLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageRole('STUDENT')
  return <AppShell role="STUDENT" user={{ name: actor.student?.fullName ?? actor.user.name, email: actor.user.email }}>{children}</AppShell>
}
