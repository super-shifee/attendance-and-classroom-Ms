import { notFound } from 'next/navigation'
import { getSql } from '@/lib/db'
import { loadCourseDetail } from '@/lib/course-detail'
import CourseDetailView from '@/components/courses/course-detail-view'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function HodCourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  const actor = await requirePageRole('HOD')
  const { courseId } = await params
  if (!/^[a-f\d]{24}$/i.test(courseId)) notFound()
  const sql = getSql()
  const detail = await loadCourseDetail(sql, courseId)
  if (!detail) notFound()
  if (!actor.departmentId || detail.course.departmentId !== actor.departmentId) notFound()
  return <CourseDetailView detail={detail} backHref="/hod/courses" backLabel="Back to department courses" />
}
