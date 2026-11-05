import Link from 'next/link'
import { notFound } from 'next/navigation'
import mongoose from 'mongoose'
import { AttendanceRecord, Course, Student, connectDb } from '@/lib/models'

export const dynamic = 'force-dynamic'

export default async function CourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const { courseId } = await params
  if (!mongoose.Types.ObjectId.isValid(courseId)) notFound()
  await connectDb()
  const course = await Course.findById(courseId).populate('lecturerId', 'fullName staffId').lean()
  if (!course) notFound()
  const [students, attendanceRecords] = await Promise.all([
    Student.find({ $or: [{ registeredCourseIds: course._id }, { _id: { $in: course.studentIds ?? [] } }] }).select('fullName ugr department').sort({ fullName: 1 }).lean(),
    AttendanceRecord.find({ courseId: course._id }).select('studentFullName ugr status checkInTime courseCode').sort({ checkInTime: -1 }).lean(),
  ])
  const lecturer = course.lecturerId as any
  return <main className="min-h-screen bg-[#f7f8fc] p-6 text-[#171a2b] sm:p-10"><div className="mx-auto max-w-6xl"><Link href="/lecturer/courses" className="text-xs font-bold text-[#5046e5]">← Back to My Courses</Link><header className="mt-6 rounded-2xl border border-[#e8e9f1] bg-white p-6"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Course details</p><h1 className="mt-2 text-3xl font-bold">{course.code} · {course.name}</h1><p className="mt-2 text-sm text-[#858698]">{lecturer?.fullName ? `Lecturer: ${lecturer.fullName}` : 'Lecturer assignment unavailable'}</p></header><div className="mt-6 grid gap-4 sm:grid-cols-2"><section className="rounded-2xl border border-[#e8e9f1] bg-white p-5"><p className="text-xs text-[#999baa]">Enrolled students</p><p className="mt-2 text-3xl font-bold">{students.length}</p></section><section className="rounded-2xl border border-[#e8e9f1] bg-white p-5"><p className="text-xs text-[#999baa]">Attendance records</p><p className="mt-2 text-3xl font-bold">{attendanceRecords.length}</p></section></div><section className="mt-6 rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h2 className="text-lg font-bold">Students in this course</h2>{students.length === 0 ? <p className="mt-4 text-sm text-[#858698]">No students are enrolled in this course yet.</p> : <div className="mt-4 divide-y">{students.map((student: any) => <div key={String(student._id)} className="flex flex-wrap items-center justify-between gap-2 py-3 text-sm"><div><p className="font-semibold">{student.fullName}</p><p className="text-xs text-[#858698]">{student.ugr}</p></div><span className="text-xs text-[#858698]">{student.department}</span></div>)}</div>}</section><section className="mt-6 rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><h2 className="text-lg font-bold">Attendance for this course</h2>{attendanceRecords.length === 0 ? <p className="mt-4 text-sm text-[#858698]">No attendance has been submitted for this course yet.</p> : <div className="mt-4 divide-y">{attendanceRecords.map((record: any) => <div key={String(record._id)} className="flex flex-wrap items-center justify-between gap-3 py-3 text-sm"><div><p className="font-semibold">{record.studentFullName}</p><p className="text-xs text-[#858698]">{record.ugr} · {record.courseCode}</p></div><div className="text-right"><p className="rounded-md bg-[#e8f8f2] px-2 py-1 text-xs font-bold text-[#269b77]">{record.status}</p><p className="mt-1 text-xs text-[#858698]">{record.checkInTime ? new Date(record.checkInTime).toLocaleString() : '—'}</p></div></div>)}</div>}</section></div></main>
}
