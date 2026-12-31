import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import NotificationCenter from '@/components/notification-center'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Notifications' }

export default async function LecturerNotificationsPage() {
  await requirePageRole('LECTURER')
  return (
    <>
      <PageHeader eyebrow="Communication" title="Send notifications" description="Send an SMS, push, or both to selected students in one of your courses. Campaign history is limited to your own courses." />
      <NotificationCenter />
    </>
  )
}
