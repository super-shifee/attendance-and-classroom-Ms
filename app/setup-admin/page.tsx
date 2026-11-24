import AdminBootstrapForm from '@/components/admin-bootstrap-form'

export const metadata = { title: 'Administrator setup · Attendly', description: 'One-time setup for the Attendly administrator account.' }
export const dynamic = 'force-dynamic'

export default function SetupAdminPage() {
  return <AdminBootstrapForm />
}
