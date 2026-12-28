import StudentNotifications from '@/components/student-notifications'
import { getSql } from '@/lib/db'

export const metadata = { title: 'Announcements · Attendly', description: 'Read academic announcements from Attendly lecturers.' }

export default async function StudentPage() {
  let studentId = ''
  try {
    const sql = getSql()
    const [student] = await sql`select id from public.students order by full_name asc limit 1`
    studentId = student ? String(student.id) : ''
  } catch {
    studentId = ''
  }
  return <StudentNotifications studentId={studentId} />
}
