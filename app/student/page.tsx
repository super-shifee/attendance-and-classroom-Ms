import StudentNotifications from '@/components/student-notifications'
import { connectDb, Student } from '@/lib/models'

export const metadata = { title: 'Announcements · Attendly', description: 'Read academic announcements from Attendly lecturers.' }

export default async function StudentPage() {
  let studentId = ''
  try {
    await connectDb()
    const student = await Student.findOne().select('_id').sort({ fullName: 1 }).lean()
    studentId = student ? String(student._id) : ''
  } catch {
    studentId = ''
  }
  return <StudentNotifications studentId={studentId} />
}
