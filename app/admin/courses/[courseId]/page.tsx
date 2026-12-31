import { notFound } from 'next/navigation'
import { getSql } from '@/lib/db'
import { loadCourseDetail } from '@/lib/course-detail'
import CourseDetailView from '@/components/courses/course-detail-view'
import { requirePageRole } from '@/lib/auth/guards'

export const dynamic = 'force-dynamic'

export default async function AdminCourseDetailsPage({ params }: { params: Promise<{ courseId: string }> }) {
  await requirePageRole('ADMIN')
  const { courseId } = await params
  if (!/^[a-f\d]{24}$/i.test(courseId)) notFound()
  const sql = getSql()
  const detail = await loadCourseDetail(sql, courseId)
  if (!detail) notFound()
  return <CourseDetailView detail={detail} backHref="/admin/courses" backLabel="Back to all courses" />
}
