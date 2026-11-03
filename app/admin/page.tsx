import { redirect } from 'next/navigation'
import { getAuthorizedActor } from '@/lib/authorization'
import ManagementPage from '@/components/management-page'
import LogoutControls from '@/components/logout-controls'

export default async function AdminPage() {
  const actor = await getAuthorizedActor()
  if (!actor) redirect('/sign-in')
  if (actor.user.role !== 'ADMIN') redirect(actor.user.role === 'STUDENT' ? '/student' : '/lecturer/overview')
  return <main className="min-h-screen bg-[#f7f8fc] p-6"><div className="mx-auto max-w-7xl"><div className="mb-8 flex items-center justify-between gap-4"><h1 className="text-3xl font-bold">Administrator Dashboard</h1><LogoutControls compact /></div><ManagementPage resource="students" /></div></main>
}
