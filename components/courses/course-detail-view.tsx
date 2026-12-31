import Link from 'next/link'
import { ArrowLeft } from 'lucide-react'
import CourseStudentsAttendance from '@/components/course-students-attendance'
import { Badge } from '@/components/ui-kit'

type Detail = NonNullable<Awaited<ReturnType<typeof import('@/lib/course-detail').loadCourseDetail>>>

export default function CourseDetailView({ detail, backHref, backLabel }: { detail: Detail; backHref: string; backLabel: string }) {
  return (
    <div>
      <Link href={backHref} className="inline-flex items-center gap-2 text-xs font-bold text-primary hover:underline">
        <ArrowLeft size={14} aria-hidden="true" /> {backLabel}
      </Link>
      <header className="mt-5 rounded-3xl border border-border bg-card p-6 sm:p-8">
        <p className="text-[11px] font-bold uppercase tracking-[.17em] text-primary">Course details</p>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h1 className="font-heading text-2xl font-bold tracking-tight sm:text-3xl">{detail.course.code} · {detail.course.name}</h1>
          <Badge tone="neutral">{detail.students.length} enrolled</Badge>
        </div>
        <p className="mt-2 text-sm text-muted-foreground">
          {detail.course.lecturerName ? `Lecturer: ${detail.course.lecturerName}` : 'Lecturer assignment unavailable'}
        </p>
      </header>
      <CourseStudentsAttendance students={detail.students} sessions={detail.sessions} records={detail.records} />
    </div>
  )
}
