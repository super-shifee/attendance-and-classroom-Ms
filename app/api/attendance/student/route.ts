import { Course, QrToken, Student } from '@/lib/models'
import { error, hashToken, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

const schema = z.object({ token: z.string().min(20), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40) })

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const parsed = schema.safeParse(await request.json()); if (!parsed.success) return error('Enter a valid name and registration number')
  const qr = await QrToken.findOne({ tokenHash: hashToken(parsed.data.token), revokedAt: null }).lean()
  if (!qr || qr.expiresAt <= new Date()) return error('Invalid or expired attendance session', 410)
  const students = await Student.find({}).select('fullName ugr').lean()
  const matches = students.filter((candidate: any) => normalizeUgr(candidate.ugr) === normalizeUgr(parsed.data.ugr))
  if (matches.length > 1) return error('Multiple student records use this registration number.', 409)
  const student = matches[0]
  if (!student) return error('No student was found with that registration number.', 403)
  if (normalizeName(student.fullName) !== normalizeName(parsed.data.fullName)) return error('The name does not match the registration number.', 403)
  const course = await Course.findOne({ _id: qr.courseId, studentIds: student._id }).lean()
  if (!course) return error('Student is not enrolled in this course', 403)
  return json({ studentId: student._id, verified: true })
}
