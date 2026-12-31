import { Badge, Card, PageHeader } from '@/components/ui-kit'
import ChangePasswordForm from '@/components/account/change-password-form'
import { roleLabel, type Actor } from '@/lib/auth/actor'

export default function ProfilePageContent({ actor, departmentName }: { actor: Actor; departmentName?: string | null }) {
  const displayName = actor.lecturer?.fullName ?? actor.student?.fullName ?? actor.user.name
  const rows: Array<[string, string]> = [
    ['Full name', displayName],
    ['Email address', actor.user.email],
    ['Role', roleLabel(actor.user.role)],
    ['Department', departmentName || 'Not assigned'],
  ]
  if (actor.student) rows.push(['Registration number', actor.student.ugr])
  if (actor.lecturer) rows.push(['Staff ID', actor.lecturer.staffId])

  return (
    <>
      <PageHeader eyebrow="Account" title="Your profile" description="Details from your account record. Contact your administrator if any of these need to change." />
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)]">
        <Card title="Account details">
          <dl className="divide-y divide-border">
            {rows.map(([label, value]) => (
              <div key={label} className="flex flex-col gap-1 py-3 first:pt-0 last:pb-0 sm:flex-row sm:items-center sm:justify-between">
                <dt className="text-xs font-semibold text-muted-foreground">{label}</dt>
                <dd className="text-sm font-semibold">{value}</dd>
              </div>
            ))}
          </dl>
          <div className="mt-4 flex items-center gap-2">
            <Badge tone="success">Active</Badge>
            <span className="text-xs text-muted-foreground">Signed in with a secure session</span>
          </div>
        </Card>
        <Card title="Change password" description="Changing your password signs out every other device.">
          <ChangePasswordForm />
        </Card>
      </div>
    </>
  )
}
