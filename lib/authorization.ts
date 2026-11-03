import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { connectDb, Lecturer, Student, User } from '@/lib/models'

export type AuthorizedActor = { session: any; user: any; lecturer?: any; student?: any }

export async function getAuthorizedActor(): Promise<AuthorizedActor | null> {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.email) return null
  await connectDb()
  const user = await User.findOne({ email: session.user.email }).lean()
  if (!user) return null
  const [lecturer, student] = await Promise.all([Lecturer.findOne({ userId: user._id }).lean(), Student.findOne({ userId: user._id }).lean()])
  return { session, user, lecturer, student }
}

export async function requireRole(roles: string[]) {
  const actor = await getAuthorizedActor()
  if (!actor) return { error: new Response(JSON.stringify({ error: 'Authentication required.' }), { status: 401, headers: { 'content-type': 'application/json' } }) }
  if (!roles.includes(actor.user.role)) return { error: new Response(JSON.stringify({ error: 'You are not authorized to perform this action.' }), { status: 403, headers: { 'content-type': 'application/json' } }) }
  return { actor }
}
