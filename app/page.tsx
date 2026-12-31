import { redirect } from 'next/navigation'
import { getActor, roleHome } from '@/lib/auth/actor'
import { adminExists } from '@/lib/auth/bootstrap'

export const dynamic = 'force-dynamic'

export default async function Home() {
  const actor = await getActor()
  if (actor) redirect(roleHome(actor.user.role))
  if (!(await adminExists())) redirect('/setup')
  redirect('/login')
}
