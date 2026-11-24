import mongoose from 'mongoose'
import { getCurrentStaff, isSameOriginRequest } from '@/lib/auth'
import { Student, StudentPushSubscription } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const subscriptionIdSchema = z.string().trim().regex(/^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i, 'Enter a valid OneSignal push subscription UUID.')

export async function PUT(request: Request) {
  if (!isSameOriginRequest(request)) return error('Request origin is not allowed.', 403)
  try {
    const staff = await getCurrentStaff()
    if (!staff) return error('Sign in is required.', 401)
  } catch { return error('Authentication service is temporarily unavailable.', 503) }
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = z.object({ studentId: z.string().regex(/^[a-f\d]{24}$/i), subscriptionId: subscriptionIdSchema }).safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid push subscription mapping.')

  try {
    const student = await Student.findById(parsed.data.studentId).select('_id').lean()
    if (!student) return error('Student was not found.', 404)
    const mapping = await StudentPushSubscription.findOneAndUpdate(
      { studentId: student._id },
      { $set: { subscriptionId: parsed.data.subscriptionId, linkedAt: new Date() } },
      { upsert: true, new: true, runValidators: true },
    ).lean()
    return json({ mapping: { studentId: String(mapping.studentId), subscriptionId: mapping.subscriptionId } })
  } catch (cause: any) {
    if (cause?.code === 11000) return error('That OneSignal subscription is already linked to another student.', 409)
    console.error('[notifications] subscription mapping failed', cause instanceof Error ? cause.message : cause)
    return error('The OneSignal subscription could not be linked.', 500)
  }
}

export async function DELETE(request: Request) {
  if (!isSameOriginRequest(request)) return error('Request origin is not allowed.', 403)
  try {
    const staff = await getCurrentStaff()
    if (!staff) return error('Sign in is required.', 401)
  } catch { return error('Authentication service is temporarily unavailable.', 503) }
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const studentId = new URL(request.url).searchParams.get('studentId')
  if (!studentId || !mongoose.Types.ObjectId.isValid(studentId)) return error('A valid studentId is required.')
  await StudentPushSubscription.deleteOne({ studentId })
  return json({ removed: true })
}
