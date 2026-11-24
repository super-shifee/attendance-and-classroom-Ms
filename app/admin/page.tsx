import { redirect } from 'next/navigation'
import { getCurrentStaff } from '@/lib/auth'
import ManagementPage from '@/components/management-page'
import StaffSignOutButton from '@/components/staff-sign-out-button'

export const dynamic = 'force-dynamic'

export default async function AdminPage() {
  const staff = await getCurrentStaff()
  if (!staff) redirect('/sign-in')
  if (staff.role !== 'ADMIN') redirect('/lecturer/notifications')
  return <main className="min-h-screen bg-[#f7f8fc] p-6"><div className="mx-auto max-w-7xl"><div className="mb-8 flex flex-wrap items-center justify-between gap-3"><h1 className="text-3xl font-bold">Administrator Dashboard</h1><div className="flex items-center gap-2"><a href="/admin/access" className="rounded-lg border border-[#e0e1ea] bg-white px-4 py-2 text-sm font-semibold text-[#5046e5]">Manage staff access</a><StaffSignOutButton /></div></div><ManagementPage resource="students" /></div></main>
}
