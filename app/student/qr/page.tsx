import { requirePageRole } from '@/lib/auth/guards'
import { EmptyState, PageHeader } from '@/components/ui-kit'
import QrCheckin from '@/components/attendance/qr-checkin'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'QR check-in' }

export default async function StudentQrPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const actor = await requirePageRole('STUDENT')
  const student = actor.student
  if (!student) return <EmptyState title="No student record is linked to this account" description="Ask your administrator or HOD to link your student profile before checking in." />
  const params = await searchParams
  const raw = Array.isArray(params.token) ? params.token[0] : params.token
  const initialToken = typeof raw === 'string' ? raw : ''

  return (
    <>
      <PageHeader eyebrow="Attendance" title="QR check-in" description="Check in only for yourself — Attendly records the signed-in student's identity, never a typed-in name." />
      <QrCheckin student={{ fullName: student.fullName, ugr: student.ugr }} initialToken={initialToken} />
    </>
  )
}
