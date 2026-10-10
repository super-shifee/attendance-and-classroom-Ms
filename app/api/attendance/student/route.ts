import { Course, QrToken, Student } from '@/lib/models'
import { error, hashToken, json, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

const schema = z.object({ token: z.string().min(20), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40) })

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const parsed = schema.safeParse(await request.json()); if (!parsed.success) return error('Enter a valid name and registration number')
  const qr = await QrToken.findOne({ tokenHash: hashToken(parsed.data.token), revokedAt: null, usedAt: null }).lean()
  if (!qr || qr.expiresAt <= new Date()) return error('Invalid or expired attendance session', 410)
  const student = await Student.findOne({ ugr: parsed.data.ugr.toUpperCase(), fullName: parsed.data.fullName }).lean()
  if (!student) return error('Student details do not match an enrolled record', 403)
  const course = await Course.findOne({ _id: qr.courseId, studentIds: student._id }).lean()
  if (!course) return error('Student is not enrolled in this course', 403)
  return json({ studentId: student._id, verified: true })
}
