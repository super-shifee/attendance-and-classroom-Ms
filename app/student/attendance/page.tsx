import { Suspense } from 'react'
import StudentAttendance from '@/components/student-attendance'

export const metadata = { title: 'Student attendance · Attendly', description: 'Securely record classroom attendance.' }

export default function StudentAttendancePage() {
  return <Suspense fallback={<main className="min-h-screen bg-[#f7f8fc] p-8 text-center">Loading attendance verification...</main>}><StudentAttendance /></Suspense>
}
