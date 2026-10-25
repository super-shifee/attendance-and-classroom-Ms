import StudentAttendancePage from './[token]/page'

export default function AttendancePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  return <StudentAttendancePage searchParams={searchParams} />
}
