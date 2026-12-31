import { requirePageRole } from '@/lib/auth/guards'
import { getSql } from '@/lib/db'
import { loadAnnouncementsForUser } from '@/lib/data'
import { PageHeader } from '@/components/ui-kit'
import AnnouncementFeed from '@/components/announcements/feed'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Announcements' }

export default async function StudentAnnouncementsPage() {
  const actor = await requirePageRole('STUDENT')
  const sql = getSql()
  const items = await loadAnnouncementsForUser(sql, { id: actor.user.id, studentId: actor.student?.id ?? null })
  return (
    <>
      <PageHeader eyebrow="Inbox" title="Announcements" description="Notices from your lecturers, HOD, and administration — only the ones addressed to you." />
      <AnnouncementFeed items={items} />
    </>
  )
}
