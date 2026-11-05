import { redirect } from 'next/navigation'
import { getAuthorizedActor } from '@/lib/authorization'
import ManagementPage from '@/components/management-page'

export default async function AdminPage() {
  const actor = await getAuthorizedActor()
  if (!actor) redirect('/sign-in')
  if (actor.user.role !== 'ADMIN') redirect('/sign-in')
  return <main className="min-h-screen bg-[#f7f8fc] p-6"><div className="mx-auto max-w-7xl"><h1 className="mb-8 text-3xl font-bold">Administrator Dashboard</h1><ManagementPage resource="students" /></div></main>
}
