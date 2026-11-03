import { AttendanceRecord } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'
export async function GET(request: Request) { const authorization = await requireRole(['LECTURER', 'ADMIN']); if (authorization.error) return authorization.error; const unavailable = await requireDb(); if (unavailable) return unavailable; const courseId = new URL(request.url).searchParams.get('courseId'); if (!courseId) return error('courseId is required'); return json({ records: await AttendanceRecord.find({ courseId }).sort({ checkInTime: -1 }).lean() }) }
