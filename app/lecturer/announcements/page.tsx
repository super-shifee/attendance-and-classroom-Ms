import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadCoursesForActor, loadSentAnnouncements } from '@/lib/data'
import { Card, PageHeader } from '@/components/ui-kit'
import AnnouncementComposer from '@/components/announcements/composer'
import AnnouncementFeed from '@/components/announcements/feed'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Announcements' }

export default async function LecturerAnnouncementsPage() {
  const actor = await requirePageRole('LECTURER')
  const sql = getSql()
  const [courses, sent] = await Promise.all([
    actor.lecturer
      ? loadCoursesForActor(sql, { role: 'LECTURER', lecturerId: actor.lecturer.id, departmentId: actor.departmentId })
      : Promise.resolve([]),
    loadSentAnnouncements(sql, actor.user.id),
  ])
  return (
    <>
      <PageHeader eyebrow="Communication" title="Announcements" description="Post an in-app announcement to the students of one of your courses. They also receive a push notification if they enabled them." />
      <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,420px)_minmax(0,1fr)]">
        <Card title="New course announcement">
          <AnnouncementComposer courses={courses.map((course) => ({ id: course.id, code: course.code, name: course.name }))} />
        </Card>
        <section>
          <h2 className="mb-3 font-heading text-sm font-bold">Announcements you sent</h2>
          <AnnouncementFeed items={sent} emptyTitle="You have not sent any announcements yet" />
        </section>
      </div>
    </>
  )
}
