import { AttendanceSession } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'
export async function POST(request: Request) { const authorization = await requireRole(['LECTURER', 'ADMIN']); if (authorization.error) return authorization.error; const unavailable = await requireDb(); if (unavailable) return unavailable; const { sessionId } = await request.json(); const session = await AttendanceSession.findOneAndUpdate({ _id: sessionId, status: 'OPEN' }, { status: 'CLOSED', closedAt: new Date() }, { new: true }); if (!session) return error('Open session not found', 404); return json({ session }) }
