import LecturerAccessGate from '@/components/lecturer-access-gate'
import ManagementPage from '@/components/management-page'

export default async function AdminPage() {
  return <main className="min-h-screen bg-[#f7f8fc] p-6"><div className="mx-auto max-w-7xl"><h1 className="mb-8 text-3xl font-bold">Administrator Dashboard</h1><LecturerAccessGate><ManagementPage resource="students" /></LecturerAccessGate></div></main>
}
