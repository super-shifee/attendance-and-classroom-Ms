import { error, json, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { mapSession } from '@/lib/rows'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { sessionId } = await request.json()
  const sql = getSql()
  const [row] = await sql`update public.attendance_sessions set status = 'CLOSED', closed_at = now() where id = ${sessionId} and status = 'OPEN' returning *`
  if (!row) return error('Open session not found', 404)
  return json({ session: mapSession(row) })
}
