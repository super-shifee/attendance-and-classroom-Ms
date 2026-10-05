import StudentAttendanceScanner from '@/components/student-attendance-scanner'

export default async function StudentAttendancePage({ searchParams }: { searchParams: Promise<{ token?: string }> }) {
  const { token } = await searchParams
  return <StudentAttendanceScanner initialToken={token} />
}

export const metadata = { title: 'Student attendance · Attendly', description: 'Scan a classroom QR code to record attendance.' }

