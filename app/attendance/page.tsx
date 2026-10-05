import StudentAttendanceScanner from '@/components/student-attendance-scanner'

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return <StudentAttendanceScanner initialToken={token} />
}

export const metadata = { title: 'Student attendance · Attendly' }
