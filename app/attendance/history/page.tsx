import { redirect } from 'next/navigation'

// Public UGR lookup was removed: attendance history now lives behind sign-in.
export default function AttendanceHistoryPage() {
  redirect('/student/attendance')
}
