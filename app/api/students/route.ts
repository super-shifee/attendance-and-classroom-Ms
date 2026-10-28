import { Course, Student, User } from '@/lib/models'
import { dbFailure, error, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const courses = ['Operating System', 'Java Programming', 'Software Engineering', 'Automata', 'Microprocessor', 'Database', 'Web Programming']
const studentInput = z.object({
  fullName: z.string().trim().min(2, 'Full name must be at least 2 characters.').max(120),
  ugr: z.string().trim().min(3, 'Registration number must be at least 3 characters.').max(40),
  department: z.string().trim().max(120).optional().default(''),
  campus: z.string().trim().min(2, 'Campus is required.').max(120),
  phoneNumber: z.string().trim().max(30).optional().default(''),
  registeredCourses: z.array(z.enum(courses as [string, ...string[]])).optional().default([]),
  courseId: z.string().regex(/^[a-f\d]{24}$/i).optional().or(z.literal('').transform(() => undefined)),
})

const firstIssue = (result: z.ZodSafeParseError<unknown>) => result.error.issues[0]?.message || 'Enter all required student information.'

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const records = await Student.find({}).sort({ createdAt: -1 }).select('fullName ugr department campus phoneNumber phone registeredCourses createdAt').lean()
    return json({ records, students: records })
  } catch (cause) {
    return dbFailure(cause, 'Student records could not be loaded from MongoDB.')
  }
}

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = studentInput.safeParse(body)
  if (!parsed.success) return error(firstIssue(parsed))
  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')

  let userId: unknown
  try {
    if (await Student.exists({ ugr })) return error('That UGR is already registered.', 409)
    if (input.courseId && !await Course.exists({ _id: input.courseId })) return error('The selected course does not exist.', 404)
    const email = `${ugr.toLowerCase()}@student.attendly.local`
    const user = await User.create({ name: normalizeName(input.fullName), email, role: 'STUDENT' })
    userId = user._id
    const phone = input.phoneNumber || undefined
    const student = await Student.create({ userId: user._id, fullName: input.fullName.replace(/\s+/g, ' '), ugr, department: input.department, campus: input.campus, phoneNumber: phone, phone, registeredCourses: input.registeredCourses })
    if (input.courseId) await Course.updateOne({ _id: input.courseId }, { $addToSet: { studentIds: student._id } })
    return json({ record: student, student }, 201)
  } catch (cause: any) {
    if (userId) await Promise.allSettled([Student.deleteOne({ userId }), User.deleteOne({ _id: userId })])
    if (cause?.code === 11000) return error('That UGR or student account is already registered.', 409)
    return dbFailure(cause, 'The student could not be saved to MongoDB.')
  }
}

export { studentInput }
