import { AttendanceRecord } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
export async function GET(request: Request) { const unavailable = await requireDb(); if (unavailable) return unavailable; const courseId = new URL(request.url).searchParams.get('courseId'); if (!courseId) return error('courseId is required'); return json({ records: await AttendanceRecord.find({ courseId }).sort({ checkInTime: -1 }).lean() }) }
