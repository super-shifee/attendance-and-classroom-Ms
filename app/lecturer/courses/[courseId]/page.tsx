import Link from 'next/link'
import { notFound } from 'next/navigation'
import mongoose from 'mongoose'
import { AttendanceRecord, AttendanceSession, Course, Lecturer, Student, connectDb } from '@/lib/models'
import { getCurrentStaff } from '@/lib/auth'
import { redirect } from 'next/navigation'
import CourseStudentsAttendance from '@/components/course-students-attendance'

export const dynamic = 'force-dynamic'

export default async function CourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const staff = await getCurrentStaff()
  if (!staff) redirect('/sign-in')
  if (staff.role !== 'LECTURER' && staff.role !== 'ADMIN') redirect('/sign-in')
  const { courseId } = await params
  if (!mongoose.Types.ObjectId.isValid(courseId)) notFound()
  await connectDb()

  const course = await Course.findById(courseId).populate('lecturerId', 'fullName staffId').lean()
  if (!course) notFound()
  if (staff.role !== 'ADMIN') {
    const lecturer = await Lecturer.findOne({ userId: staff.id }).select('_id').lean()
    if (!lecturer || String((course.lecturerId as any)?._id ?? course.lecturerId) !== String(lecturer._id)) notFound()
  }

  const [registeredStudents, assignedStudents, sessions, attendanceRecords] = await Promise.all([
    Student.find({ registeredCourseIds: course._id }).select('_id fullName ugr department').lean(),
    Student.find({ _id: { $in: course.studentIds ?? [] } }).select('_id fullName ugr department').lean(),
    AttendanceSession.find({ courseId: course._id }).select('_id startsAt endsAt expiresAt status closedAt gracePeriodMinutes').sort({ startsAt: -1 }).lean(),
    AttendanceRecord.find({ courseId: course._id }).select('_id studentId sessionId courseId status date checkInTime').sort({ checkInTime: -1 }).lean(),
  ])

  const enrolled = new Map<string, any>()
  for (const student of [...registeredStudents, ...assignedStudents]) enrolled.set(String(student._id), student)
  const studentIds = new Set(enrolled.keys())
  const sessionIds = new Set(sessions.map((session: any) => String(session._id)))
  const lecturer = course.lecturerId as any

  return <main className="min-h-screen bg-[#f7f8fc] p-5 text-[#171a2b] sm:p-8 lg:p-10"><div className="mx-auto max-w-7xl">
    <Link href="/lecturer/courses" className="inline-flex items-center gap-2 text-xs font-bold text-[#5046e5] hover:text-[#3931bd]">← Back to My Courses</Link>
    <header className="mt-6 rounded-3xl border border-[#e8e9f1] bg-white p-6 sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Course details</p><h1 className="mt-2 text-2xl font-bold tracking-tight sm:text-3xl">{course.code} · {course.name}</h1><p className="mt-2 text-sm text-[#858698]">{lecturer?.fullName ? `Lecturer: ${lecturer.fullName}` : 'Lecturer assignment unavailable'}</p></header>
    <CourseStudentsAttendance
      students={[...enrolled.values()].map((student: any) => ({ id: String(student._id), fullName: student.fullName, ugr: student.ugr, department: student.department }))}
      sessions={sessions.map((session: any) => ({ id: String(session._id), startsAt: session.startsAt.toISOString(), endsAt: session.endsAt.toISOString(), expiresAt: session.expiresAt.toISOString(), closedAt: session.closedAt?.toISOString() ?? null, status: session.status }))}
      records={attendanceRecords.filter((record: any) => String(record.courseId) === String(course._id) && studentIds.has(String(record.studentId)) && sessionIds.has(String(record.sessionId))).map((record: any) => ({ id: String(record._id), studentId: String(record.studentId), sessionId: String(record.sessionId), status: record.status, date: record.date.toISOString(), checkInTime: record.checkInTime.toISOString() }))}
    />
  </div></main>
}
