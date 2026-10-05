import { Course, QrToken, Student } from '@/lib/models'
import { error, hashToken, json, requireDb } from '@/lib/attendance-api'

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const body = await request.json().catch(() => null)
  const token = typeof body?.token === 'string' ? body.token.trim() : ''
  const ugr = typeof body?.ugr === 'string' ? body.ugr.trim().toUpperCase() : ''
  if (!token || !ugr) return error('Token and UGR number are required')

  const qr = await QrToken.findOne({ tokenHash: hashToken(token), usedAt: null, revokedAt: null }).lean()
  if (!qr) return error('Invalid QR Code', 410)
  if (qr.expiresAt <= new Date()) return error('QR Code Expired', 410)

  const [student, course] = await Promise.all([
    Student.findOne({ ugr }).lean(),
    Course.findById(qr.courseId).lean(),
  ])

  if (!student) return error('Invalid UGR Number', 404)
  if (!course || !course.studentIds.some((id: unknown) => String(id) === String(student._id))) {
    return error('UGR does not match your account.', 403)
  }

  return json({ valid: true, student: { name: student.fullName, ugr: student.ugr } })
}

export const dynamic = 'force-dynamic'

void dynamic

