import { normalizeName, normalizeUgr } from '@/lib/attendance-api'
import { Student } from '@/lib/models'

export type VerifiedStudent = { _id: string; fullName: string; ugr: string }
export type StudentVerification = { ok: true; student: VerifiedStudent } | { ok: false; status: number; error: string }

export async function verifyStudentIdentity(ugrInput: string, fullNameInput: string): Promise<StudentVerification> {
  const ugr = normalizeUgr(ugrInput)
  const matches = await Student.find({ ugr }).select('_id fullName ugr').collation({ locale: 'en', strength: 2 }).lean()
  if (matches.length > 1) {
    return { ok: false, status: 409, error: 'Multiple student records use this registration number. Contact an administrator.' }
  }
  const match: any = matches[0]
  if (!match) {
    return { ok: false, status: 404, error: 'No student was found with that registration number. Use your official UGR or contact the administrator.' }
  }
  if (normalizeName(String(match.fullName)) !== normalizeName(fullNameInput)) {
    return { ok: false, status: 403, error: 'The name does not match the registration number.' }
  }
  return {
    ok: true,
    student: { _id: String(match._id), fullName: String(match.fullName), ugr: normalizeUgr(String(match.ugr)) },
  }
}
