import { StudentAttendance } from '@/components/attendance-workflow'

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return <StudentAttendance initialToken={token} />
}

export const metadata = { title: 'Student attendance · Attendly' }
