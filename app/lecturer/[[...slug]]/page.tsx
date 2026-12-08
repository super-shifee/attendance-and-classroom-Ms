import LecturerAccessGate from '@/components/lecturer-access-gate'
import LecturerDashboard from '@/components/lecturer-dashboard'

export default async function LecturerRoute({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  const section = slug[0] || 'overview'
  const detail = slug[1]
  const allowed = ['overview', 'attendance', 'courses', 'students', 'lecturers', 'classrooms', 'qr-codes', 'reports', 'announcements', 'notifications']
  return <LecturerAccessGate><LecturerDashboard section={allowed.includes(section) ? section : 'not-found'} detail={detail} /></LecturerAccessGate>
}

export function generateStaticParams() {
  return ['overview', 'attendance', 'courses', 'students', 'lecturers', 'classrooms', 'qr-codes', 'reports', 'announcements', 'notifications'].map((slug) => ({ slug: [slug] }))
}

export const dynamicParams = true

export async function generateMetadata({ params }: { params: Promise<{ slug?: string[] }> }) {
  const { slug = [] } = await params
  return { title: `${slug[0] ? slug[0].replace('-', ' ') : 'overview'} · Attendly`, description: 'Manage attendance, courses, and student records.' }
}
