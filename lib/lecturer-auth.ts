import { NextResponse } from 'next/server'
import { connectDb, Lecturer, User } from '@/lib/models'
import { LECTURER_SESSION_COOKIE, readCookie, readLecturerSession } from '@/lib/lecturer-session'
import { hashPassword, verifyPassword } from '@/lib/password'

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i
const LECTURER_FIELDS = '_id fullName staffId campus'
let unusablePasswordHash: Promise<string> | undefined
const placeholderHash = () => (unusablePasswordHash ??= hashPassword('no-account-uses-this-password'))

export async function authenticateLecturer(email: string, password: string) {
  await connectDb()
  const user: any = await User.findOne({ email: email.trim().toLowerCase(), role: 'LECTURER' })
    .collation({ locale: 'en', strength: 2 })
    .select('_id passwordHash')
    .lean()
  // Spend the same hashing time for unknown accounts so response timing does not reveal which emails exist.
  const passwordMatches = await verifyPassword(password, user?.passwordHash || await placeholderHash())
  if (!user || !passwordMatches) return null
  const lecturer: any = await Lecturer.findOne({ userId: user._id }).select(LECTURER_FIELDS).lean()
  return lecturer ? { userId: String(user._id), lecturer } : null
}

export async function getLecturerSession(request: Request) {
  const userId = readLecturerSession(readCookie(request.headers.get('cookie'), LECTURER_SESSION_COOKIE))
  if (!userId || !OBJECT_ID_PATTERN.test(userId)) return null
  await connectDb()
  const [user, lecturer] = await Promise.all([
    User.exists({ _id: userId, role: 'LECTURER' }),
    Lecturer.findOne({ userId }).select(LECTURER_FIELDS).lean(),
  ])
  if (!user || !lecturer) return null
  return { lecturer: lecturer as any }
}

export async function requireLecturer(request: Request): Promise<{ ok: true; lecturer: any } | { ok: false; response: NextResponse }> {
  const session = await getLecturerSession(request)
  if (!session) return { ok: false, response: NextResponse.json({ error: 'Sign in as a lecturer to continue.' }, { status: 401 }) }
  return { ok: true, lecturer: session.lecturer }
}
