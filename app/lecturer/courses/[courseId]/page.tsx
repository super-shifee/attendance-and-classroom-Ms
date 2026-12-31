import { notFound } from 'next/navigation'
import { getSql } from '@/lib/db'
import { loadCourseDetail } from '@/lib/course-detail'
import CourseDetailView from '@/components/courses/course-detail-view'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function LecturerCourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const actor = await requirePageRole('LECTURER')
  const { courseId } = await params
  if (!/^[a-f\d]{24}$/i.test(courseId)) notFound()
  const sql = getSql()
  const detail = await loadCourseDetail(sql, courseId)
  if (!detail) notFound()
  if (!actor.lecturer || detail.course.lecturerId !== actor.lecturer.id) notFound()
  return <CourseDetailView detail={detail} backHref="/lecturer/courses" backLabel="Back to My Courses" />
}
