import { AttendanceRecord } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
export async function GET(request: Request) { const unavailable = await requireDb(); if (unavailable) return unavailable; const studentId = new URL(request.url).searchParams.get('studentId'); if (!studentId) return error('studentId is required'); return json({ records: await AttendanceRecord.find({ studentId }).sort({ checkInTime: -1 }).lean() }) }
