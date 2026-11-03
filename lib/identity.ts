import { connectDb, Lecturer, Student, User } from '@/lib/models'
import { normalizeUgr } from '@/lib/attendance-api'
import { authEmail, normalizeLoginId, type AuthRole } from '@/lib/auth-identifiers'

export { authEmail, normalizeLoginId }
export type { AuthRole }

export async function resolveAuthEmail(role: AuthRole, id: string) {
  await connectDb()
  const normalized = normalizeLoginId(role, id)
  if (role === 'STUDENT') {
    const students = await Student.find().select('userId ugr').lean()
    const student = students.find((candidate: any) => normalizeUgr(String(candidate.ugr)) === normalized)
    if (!student) return null
    const user = student.userId ? await User.findById(student.userId).select('email role').lean() : null
    return user?.role === role ? user.email : authEmail(role, student.ugr)

  }
  if (role === 'LECTURER') {
    const lecturer = await Lecturer.findOne({ staffId: normalized }).select('userId').lean()
    if (!lecturer) return null
    const user = await User.findById(lecturer.userId).select('email role').lean()
    return user?.role === role ? user.email : null
  }
  const user = await User.findOne({ role, adminId: normalized }).select('email role').lean()
  return user?.role === role ? user.email : null
}
