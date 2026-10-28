import { Student } from '@/lib/models'
import { dbFailure, error, json, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { studentInput } from '../route'
import mongoose from 'mongoose'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  if (!mongoose.isValidObjectId(id)) return error('Invalid student id.')
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = studentInput.safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message || 'Enter all required student information.')
  const { courseId: _courseId, ...input } = parsed.data
  const ugr = normalizeUgr(input.ugr)
  if (!/^[A-Z0-9]+$/.test(ugr)) return error('Registration number may contain only letters, digits, spaces, slashes, hyphens, or underscores.')
  const phone = input.phoneNumber || undefined
  try {
    const record = await Student.findByIdAndUpdate(id, { $set: { ...input, fullName: input.fullName.replace(/\s+/g, ' '), ugr, phoneNumber: phone, phone } }, { new: true, runValidators: true }).select('fullName ugr department campus phoneNumber registeredCourses createdAt').lean()
    if (!record) return error('Student record not found.', 404)
    return json({ record })
  } catch (cause: any) {
    if (cause?.code === 11000) return error('That UGR is already registered.', 409)
    return dbFailure(cause, 'Could not update student record.')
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
    return json({ ok: true })
  } catch (cause) {
    return dbFailure(cause, 'Could not delete student record.')
  }
}
