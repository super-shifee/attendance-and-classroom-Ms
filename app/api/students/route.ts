import { Course, Student, User } from '@/lib/models'
import { error, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

const studentSchema = z.object({
  fullName: z.string().trim().min(2).max(120),
  ugr: z.string().trim().min(3).max(40),
  department: z.string().trim().max(120).optional(),
  campus: z.string().trim().min(2).max(120),
  courseId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
})

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const students = await Student.find({}).select('fullName ugr department campus').sort({ fullName: 1 }).lean()
  return json({ students })
}

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const parsed = studentSchema.safeParse(await request.json())
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Enter valid student details.')

  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')

  const existing = await Student.findOne({ ugr }).select('_id').lean()
  if (existing) return error('That registration number is already registered.', 409)
  const email = `${ugr.toLowerCase()}@student.attendly.local`
  const user = await User.create({ name: normalizeName(input.fullName), email, role: 'STUDENT' })
  try {
    const student = await Student.create({ userId: user._id, fullName: input.fullName.trim().replace(/\s+/g, ' '), ugr, department: input.department?.trim(), campus: input.campus.trim() })
    if (input.courseId) {
      const course = await Course.findByIdAndUpdate(input.courseId, { $addToSet: { studentIds: student._id } }, { new: true }).lean()
      if (!course) return error('Student was registered, but the selected course does not exist.', 400)
    }
    return json({ student }, 201)
  } catch (cause: any) {
    await Promise.allSettled([Student.deleteOne({ userId: user._id }), User.deleteOne({ _id: user._id })])
    if (cause?.code === 11000) return error('That registration number or student account is already registered.', 409)
    throw cause
  }
}
