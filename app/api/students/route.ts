import { Course, Student, User } from '@/lib/models'
import { error, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { studentInput } from '@/lib/student-input'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const records = await Student.find({}).sort({ createdAt: -1 }).select('fullName ugr department campus phoneNumber phone registeredCourses createdAt').lean()
    const normalized = records.map((record: any) => ({ ...record, phoneNumber: record.phoneNumber ?? record.phone ?? '', registeredCourses: record.registeredCourses ?? [] }))
    return json({ records: normalized, students: normalized })
  } catch (cause) {
    console.error('[students] load failed', cause instanceof Error ? cause.message : cause)
    return error('Student records could not be loaded from MongoDB.', 503)
  }
}

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = studentInput.safeParse(body)
  if (!parsed.success) return error('Enter all student information and select at least one course.')
  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9/ _-]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')

  let userId: unknown = null
  try {
    if (await Student.exists({ ugr })) return error('That UGR is already registered.', 409)
    if (input.courseId && !await Course.exists({ _id: input.courseId })) return error('The selected course does not exist.', 404)
    const email = `${ugr.toLowerCase().replace(/[^a-z0-9]+/g, '.')}@student.attendly.local`
    // Reuse an orphaned student account (e.g. left by an earlier delete) instead of failing on the unique email.
    const user = await User.findOneAndUpdate(
      { email, role: 'STUDENT' },
      { $set: { name: normalizeName(input.fullName) }, $setOnInsert: { email, role: 'STUDENT' } },
      { upsert: true, returnDocument: 'after' },
    )
    userId = user._id
    const phoneNumber = input.phoneNumber.trim()
    const student = await Student.create({ userId: user._id, fullName: input.fullName.trim().replace(/\s+/g, ' '), ugr, department: input.department, campus: input.campus.trim(), phoneNumber, phone: phoneNumber, registeredCourses: input.registeredCourses })
    if (input.courseId) await Course.updateOne({ _id: input.courseId }, { $addToSet: { studentIds: student._id } })
    return json({ record: student, student }, 201)
  } catch (cause: any) {
    if (userId) await Promise.allSettled([Student.deleteOne({ userId }), User.deleteOne({ _id: userId })])
    if (cause?.code === 11000) return error('That UGR or student account is already registered.', 409)
    console.error('[students] save failed', cause instanceof Error ? cause.message : cause)
    return error('The student record could not be saved to MongoDB.', 500)
  }
}

