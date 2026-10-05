import { Suspense } from 'react'
import StudentAttendance from '@/components/student-attendance'

export default function AttendanceScanPage() {
  return <Suspense fallback={<main className="min-h-screen bg-[#f7f8fc] p-8 text-center">Loading attendance verification...</main>}><StudentAttendance /></Suspense>
}
