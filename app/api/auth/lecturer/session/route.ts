import { NextResponse } from 'next/server'
import { requireDb } from '@/lib/attendance-api'
import { requireLecturer } from '@/lib/lecturer-auth'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const auth = await requireLecturer(request)
  if (!auth.ok) return auth.response
  const { _id, fullName, staffId, campus } = auth.lecturer
  return NextResponse.json({ lecturer: { _id: String(_id), fullName, staffId, campus } })
}
