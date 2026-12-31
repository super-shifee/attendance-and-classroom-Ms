import { NextResponse } from 'next/server'
import { getActor, roleHome } from '@/lib/auth/actor'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const actor = await getActor()
  if (!actor) return NextResponse.json({ authenticated: false }, { status: 401 })
  return NextResponse.json({
    authenticated: true,
    user: { id: actor.user.id, name: actor.user.name, email: actor.user.email, role: actor.user.role },
    home: roleHome(actor.user.role),
    student: actor.student ? { id: actor.student.id, fullName: actor.student.fullName, ugr: actor.student.ugr } : null,
    lecturer: actor.lecturer ? { id: actor.lecturer.id, fullName: actor.lecturer.fullName } : null,
  })
}
