import { NextResponse } from 'next/server'
import { getAuthorizedActor } from '@/lib/authorization'

export async function GET() {
  const actor = await getAuthorizedActor()
  if (!actor) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  return NextResponse.json({ role: actor.user.role, userId: String(actor.user._id), lecturerId: actor.lecturer ? String(actor.lecturer._id) : null, studentId: actor.student ? String(actor.student._id) : null })
}
