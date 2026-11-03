import { redirect } from 'next/navigation'
import StudentNotifications from '@/components/student-notifications'
import { getAuthorizedActor } from '@/lib/authorization'

export const metadata = { title: 'Announcements · Attendly', description: 'Read academic announcements from Attendly lecturers.' }

export default async function StudentPage() {
  const actor = await getAuthorizedActor()
  if (!actor) redirect('/sign-in')
  if (actor.user.role !== 'STUDENT' || !actor.student) redirect('/lecturer/overview')
  return <StudentNotifications studentId={String(actor.student._id)} />
}
