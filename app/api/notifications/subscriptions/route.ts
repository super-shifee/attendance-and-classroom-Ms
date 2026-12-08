import { z } from 'zod'
import { error, json, requireDb } from '@/lib/attendance-api'
import { studentVerificationRejection } from '@/lib/attempt-rate-limit'
import { StudentPushSubscription } from '@/lib/models'
import { verifyStudentIdentity } from '@/lib/student-identity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const subscriptionIdPattern = /^[a-f\d]{8}-[a-f\d]{4}-[1-8][a-f\d]{3}-[89ab][a-f\d]{3}-[a-f\d]{12}$/i
const identitySchema = z.object({
  ugr: z.string().trim().min(3).max(40),
  fullName: z.string().trim().min(2).max(120),
})
const linkSchema = identitySchema.extend({
  subscriptionId: z.string().trim().regex(subscriptionIdPattern, 'Enter a valid OneSignal push subscription UUID.'),
})

async function readJson(request: Request): Promise<unknown> {
  try {
    return await request.json()
  } catch {
    return null
  }
}

export async function PUT(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const parsed = linkSchema.safeParse(await readJson(request))
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid push subscription request.')

  const rejection = await studentVerificationRejection(request, parsed.data.ugr)
  if (rejection) return rejection

  const verification = await verifyStudentIdentity(parsed.data.ugr, parsed.data.fullName)
  if (!verification.ok) return error(verification.error, verification.status)
  const { _id: studentId, ugr } = verification.student

  try {
    await StudentPushSubscription.deleteMany({ subscriptionId: parsed.data.subscriptionId, studentId: { $ne: studentId } })
    await StudentPushSubscription.findOneAndUpdate(
      { studentId },
      { $set: { externalId: ugr, subscriptionId: parsed.data.subscriptionId, active: true, linkedAt: new Date() } },
      { upsert: true, runValidators: true },
    )
    return json({ linked: true, ugr })
  } catch (cause) {
    console.error('[notifications] push link failed', cause instanceof Error ? cause.message : cause)
    return error('Push notifications could not be linked to this student.', 500)
  }
}

export async function DELETE(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  const parsed = identitySchema.safeParse(await readJson(request))
  if (!parsed.success) return error('Enter your full name and registration number (UGR).')

  const rejection = await studentVerificationRejection(request, parsed.data.ugr)
  if (rejection) return rejection

  const verification = await verifyStudentIdentity(parsed.data.ugr, parsed.data.fullName)
  if (!verification.ok) return error(verification.error, verification.status)

  await StudentPushSubscription.deleteOne({ studentId: verification.student._id })
  return json({ removed: true })
}
