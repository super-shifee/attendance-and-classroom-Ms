import { requirePageRole } from '@/lib/auth/guards'
import { PageHeader } from '@/components/ui-kit'
import AccountsManager from '@/components/manage/accounts-manager'

export const dynamic = 'force-dynamic'
export const metadata = { title: 'Accounts' }

export default async function AdminAccountsPage() {
  await requirePageRole('ADMIN')
  return (
    <>
      <PageHeader
        eyebrow="Access control"
        title="Accounts &amp; departments"
        description="Create HOD and administrator accounts, change roles, disable access instantly, and issue single-use invite or password-reset links."
      />
      <AccountsManager />
    </>
  )
}
