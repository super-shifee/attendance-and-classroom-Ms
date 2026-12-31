import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadCoursesForActor, loadSentAnnouncements } from '@/lib/data'
import { Card, PageHeader } from '@/components/ui-kit'
import AnnouncementComposer from '@/components/announcements/composer'
import AnnouncementFeed from '@/components/announcements/feed'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Announcements' }

export default async function HodAnnouncementsPage() {
  const actor = await requirePageRole('HOD')
  const sql = getSql()
  const [courses, sent, department] = await Promise.all([
    loadCoursesForActor(sql, { role: 'HOD', departmentId: actor.departmentId }),
    loadSentAnnouncements(sql, actor.user.id),
    actor.departmentId ? sql`select name from public.departments where id = ${actor.departmentId} limit 1` : Promise.resolve([]),
  ])
  return (
    <>
      <PageHeader eyebrow="Communication" title="Announcements" description="Reach every student, lecturer, and HOD in your department, or just the students of one course." />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card title="New announcement">
          <AnnouncementComposer
            courses={courses.map((course) => ({ id: course.id, code: course.code, name: course.name }))}
            allowDepartment
            departmentName={department[0]?.name ?? null}
          />
        </Card>
        <section>
          <h2 className="mb-3 font-heading text-sm font-bold">Announcements you sent</h2>
          <AnnouncementFeed items={sent} emptyTitle="You have not sent any announcements yet" />
        </section>
      </div>
    </>
  )
}
