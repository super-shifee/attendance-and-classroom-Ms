import { Course, Student, User } from '@/lib/models'
import { error, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'
import { z } from 'zod'

const studentInput = z.object({ fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40), department: z.string().trim().max(120).optional().default(''), campus: z.string().trim().min(2).max(120), phoneNumber: z.string().trim().min(1).max(30), registeredCourses: z.array(z.string().trim().min(1)).min(1), courseId: z.string().regex(/^[a-f\d]{24}$/i).optional() })

export async function GET() {
  const authorization = await requireRole(['ADMIN', 'LECTURER'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const records = await Student.find({}).sort({ createdAt: -1 }).select('fullName ugr department campus phoneNumber phone registeredCourses registeredCourseIds createdAt').lean()
  return json({ records, students: records })
}

export async function POST(request: Request) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const parsed = studentInput.safeParse(await request.json())
  if (!parsed.success) return error('Enter all student information and select at least one course.')
  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9/ _-]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')
  if (await Student.findOne({ ugr }).select('_id').lean()) return error('That UGR is already registered.', 409)
  const email = `${ugr.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@student.attendly.local`
  const user = await User.create({ name: normalizeName(input.fullName), email, role: 'STUDENT' })
  try {
    const selectedCourses = await Course.find({ name: { $in: input.registeredCourses } }).select('_id name').lean()
    if (selectedCourses.length !== input.registeredCourses.length) return error('One or more selected courses do not exist in MongoDB.', 400)
    const student = await Student.create({ userId: user._id, fullName: input.fullName.trim().replace(/\s+/g, ' '), ugr, department: input.department, campus: input.campus.trim(), phoneNumber: input.phoneNumber.trim(), phone: input.phoneNumber.trim(), registeredCourses: selectedCourses.map((course: any) => course.name), registeredCourseIds: selectedCourses.map((course: any) => course._id) })
    const courseIds = selectedCourses.map((course: any) => course._id)
    if (input.courseId && !courseIds.some((courseId: any) => String(courseId) === input.courseId)) courseIds.push(input.courseId)
    const updatedCourses = await Course.updateMany({ _id: { $in: courseIds } }, { $addToSet: { studentIds: student._id } })
    if (updatedCourses.matchedCount !== courseIds.length) return error('Student was registered, but one or more selected courses do not exist.', 400)
    return json({ record: student, student }, 201)
  } catch (cause: any) {
    await Promise.allSettled([Student.deleteOne({ userId: user._id }), User.deleteOne({ _id: user._id })])
    if (cause?.code === 11000) return error('That UGR or student account is already registered.', 409)
    throw cause
  }
}

export { studentInput }
