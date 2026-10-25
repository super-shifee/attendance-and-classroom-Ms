import StudentAttendancePage from './[token]/page'

export default async function AttendancePage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const value = await searchParams
  const token = Array.isArray(value.token) ? value.token[0] ?? '' : value.token ?? ''
  return <StudentAttendancePage initialToken={token} />
}
