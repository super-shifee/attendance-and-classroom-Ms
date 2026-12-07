import { z } from 'zod'
import { error, json, requireDb } from '@/lib/attendance-api'
import { studentVerificationRejection } from '@/lib/attempt-rate-limit'
import { createOneSignalIdentityToken } from '@/lib/onesignal'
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

  try {
    const identityToken = createOneSignalIdentityToken(verification.student.ugr)
    return json({ student: verification.student, identityToken })
  } catch (cause) {
    console.error('[notifications] identity token signing failed', cause instanceof Error ? cause.message : cause)
    return error('OneSignal identity verification could not sign a login token. Check ONESIGNAL_IDENTITY_VERIFICATION_KEY.', 500)
  }
}
