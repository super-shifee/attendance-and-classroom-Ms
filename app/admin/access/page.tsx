import { redirect } from 'next/navigation'
import StaffAccountForm from '@/components/staff-account-form'
import StaffSignOutButton from '@/components/staff-sign-out-button'
import { getCurrentStaff } from '@/lib/auth'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Staff access · Attendly', description: 'Provision teacher and administrator accounts.' }

export default async function StaffAccessPage() {
  const staff = await getCurrentStaff()
  if (!staff) redirect('/sign-in')
  if (staff.role !== 'ADMIN') redirect('/lecturer/notifications')
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#1d1d32] sm:px-8"><div className="mx-auto max-w-4xl"><header className="mb-7 flex flex-wrap items-center justify-between gap-3"><div><a href="/admin" className="text-sm font-semibold text-[#5046e5]">← Administrator dashboard</a><h1 className="mt-3 text-3xl font-bold">Staff access</h1><p className="mt-1 text-sm text-[#777b8c]">Signed in as {staff.email}</p></div><StaffSignOutButton /></header><StaffAccountForm /></div></main>
}
