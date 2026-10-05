import { AttendanceSession, Student } from '@/lib/models'
import { error, json, requireDb, sessionIdSchema } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const body = await request.json()
  const parsed = sessionIdSchema.safeParse(body.studentId); if (!parsed.success || typeof body.ugr !== 'string') return error('Student ID and UGR number are required')
  if (body.sessionId) { const session = await AttendanceSession.findOne({ _id: body.sessionId, status: 'OPEN' }).lean(); if (!session) return error('Attendance Session Closed', 410) }
  const student = await Student.findById(parsed.data).lean()
  if (!student || student.ugr !== body.ugr.trim().toUpperCase()) return error('UGR does not match your account.', 403)
  return json({ verified: true, student: { id: student._id, fullName: student.fullName, ugr: student.ugr, department: student.department, campus: student.campus } })
}
