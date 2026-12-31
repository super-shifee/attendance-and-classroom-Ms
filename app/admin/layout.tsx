import AppShell from '@/components/layout/app-shell'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function AdminLayout({ children }: { children: React.ReactNode }) {
  const actor = await requirePageRole('ADMIN')
  return <AppShell role="ADMIN" user={{ name: actor.user.name, email: actor.user.email }}>{children}</AppShell>
}
