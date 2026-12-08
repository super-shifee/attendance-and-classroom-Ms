import { z } from 'zod'
import { error, json, requireDb } from '@/lib/attendance-api'
import { studentVerificationRejection } from '@/lib/attempt-rate-limit'
import { InAppNotification } from '@/lib/models'
import { verifyStudentIdentity } from '@/lib/student-identity'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const identitySchema = z.object({
  ugr: z.string().trim().min(3).max(40),
  fullName: z.string().trim().min(2).max(120),
})

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable

  let body: unknown
  try {
    body = await request.json()
  } catch {
    return error('Request body must be valid JSON.')
  }
  const parsed = identitySchema.safeParse(body)
  if (!parsed.success) return error('Enter your full name and registration number (UGR).')

  const rejection = await studentVerificationRejection(request, parsed.data.ugr)
  if (rejection) return rejection

  const verification = await verifyStudentIdentity(parsed.data.ugr, parsed.data.fullName)
  if (!verification.ok) return error(verification.error, verification.status)

  const notifications = await InAppNotification.find({ studentId: verification.student._id })
    .sort({ createdAt: -1 })
    .limit(100)
    .lean()
  return json({ notifications })
}
