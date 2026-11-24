import { redirect } from 'next/navigation'
import { getCurrentStaff } from '@/lib/auth'
import LecturerDashboard from '@/components/lecturer-dashboard'

export const dynamic = 'force-dynamic'

export default async function LecturerRoute({ params }: { params: Promise<{ slug?: string[] }> }) {
  const staff = await getCurrentStaff()
  if (!staff) redirect('/sign-in')
  if (staff.role !== 'LECTURER' && staff.role !== 'ADMIN') redirect('/sign-in')
  const { slug = [] } = await params
  const section = slug[0] || 'overview'
  const detail = slug[1]
  const allowed = ['overview', 'attendance', 'courses', 'students', 'lecturers', 'classrooms', 'qr-codes', 'reports', 'announcements', 'notifications']
  return <LecturerDashboard section={allowed.includes(section) ? section : 'not-found'} detail={detail} />
}

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return { title: `${slug[0] ? slug[0].replace('-', ' ') : 'overview'} · Attendly`, description: 'Manage attendance, courses, and student records.' }
}
