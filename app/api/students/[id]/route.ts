import { Course, Student, User } from '@/lib/models'
import { error, json, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { studentInput } from '@/lib/student-input'
import mongoose from 'mongoose'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const recordFields = 'fullName ugr department campus phoneNumber phone registeredCourses createdAt'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!mongoose.isValidObjectId(id)) return error('Invalid student id.')
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = studentInput.safeParse(body)
  if (!parsed.success) return error('Enter all student information and select at least one course.')

  const input = parsed.data
  const ugr = normalizeUgr(input.ugr)
  try {
    if (await Student.exists({ ugr, _id: { $ne: id } })) return error('That UGR is already registered.', 409)
    const phoneNumber = input.phoneNumber.trim()
    const record = await Student.findByIdAndUpdate(
      id,
      { $set: { fullName: input.fullName.trim().replace(/\s+/g, ' '), ugr, department: input.department, campus: input.campus.trim(), phoneNumber, phone: phoneNumber, registeredCourses: input.registeredCourses } },
      { returnDocument: 'after', runValidators: true },
    ).select(recordFields).lean()
    if (!record) return error('Student record not found.', 404)
    return json({ record })
  } catch (cause: any) {
    if (cause?.code === 11000) return error('That UGR is already registered.', 409)
    console.error('[students] update failed', cause instanceof Error ? cause.message : cause)
    return error('Could not update student record in MongoDB.', 500)
  }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!mongoose.isValidObjectId(id)) return error('Invalid student id.')
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  try {
    const record = await Student.findByIdAndDelete(id)
    if (!record) return error('Student record not found.', 404)
    await Promise.all([
      record.userId ? User.deleteOne({ _id: record.userId, role: 'STUDENT' }) : null,
      Course.updateMany({ studentIds: record._id }, { $pull: { studentIds: record._id } }),
    ])
    return json({ ok: true })
  } catch (cause) {
    console.error('[students] delete failed', cause instanceof Error ? cause.message : cause)
    return error('Could not delete student record from MongoDB.', 500)
  }
}
