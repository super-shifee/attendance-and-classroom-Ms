import { NextResponse } from 'next/server'
import { connectDb, Lecturer, User } from '@/lib/models'
import { LECTURER_SESSION_COOKIE, readCookie, readLecturerSession } from '@/lib/lecturer-session'
import { isLockedOut, lockoutAfterFailure, retryAfterSeconds } from '@/lib/login-throttle'
import { hashPassword, verifyPassword } from '@/lib/password'

const OBJECT_ID_PATTERN = /^[a-f\d]{24}$/i
const LECTURER_FIELDS = '_id fullName staffId campus'
let unusablePasswordHash: Promise<string> | undefined
const placeholderHash = () => (unusablePasswordHash ??= hashPassword('no-account-uses-this-password'))

export type LecturerSignIn =
  | { status: 'ok'; userId: string; lecturer: any }
  | { status: 'invalid' }
  | { status: 'locked'; retryAfterSeconds: number }

export async function authenticateLecturer(email: string, password: string): Promise<LecturerSignIn> {
  await connectDb()
  const now = Date.now()
  const user: any = await User.findOne({ email: email.trim().toLowerCase(), role: 'LECTURER' })
    .collation({ locale: 'en', strength: 2 })
    .select('_id passwordHash failedLoginAttempts lockedUntil')
    .lean()
  // Always run the hash comparison so response timing does not reveal which emails exist or are locked.
  const passwordMatches = await verifyPassword(password, user?.passwordHash || await placeholderHash())

  if (user && isLockedOut(user.lockedUntil, now)) {
    return { status: 'locked', retryAfterSeconds: retryAfterSeconds(user.lockedUntil, now) }
  }
  if (!user || !passwordMatches) {
    if (user) await recordFailedAttempt(user._id, now)
    return { status: 'invalid' }
  }

  const lecturer: any = await Lecturer.findOne({ userId: user._id }).select(LECTURER_FIELDS).lean()
  if (!lecturer) return { status: 'invalid' }
  await User.updateOne({ _id: user._id }, { $set: { failedLoginAttempts: 0 }, $unset: { lockedUntil: 1 } })
  return { status: 'ok', userId: String(user._id), lecturer }
}

async function recordFailedAttempt(userId: unknown, now: number) {
  const updated: any = await User.findByIdAndUpdate(userId, { $inc: { failedLoginAttempts: 1 } }, { new: true }).select('failedLoginAttempts').lean()
  const lockedUntil = lockoutAfterFailure(updated?.failedLoginAttempts ?? 0, now)
  if (lockedUntil) await User.updateOne({ _id: userId }, { $set: { failedLoginAttempts: 0, lockedUntil } })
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
  let session: Awaited<ReturnType<typeof getLecturerSession>>
  try {
    session = await getLecturerSession(request)
  } catch (cause) {
    console.error('[auth] lecturer session lookup failed', cause instanceof Error ? cause.message : cause)
    return { ok: false, response: NextResponse.json({ error: 'Lecturer sign-in could not be checked. Try again shortly.' }, { status: 503 }) }
  }
  if (!session) return { ok: false, response: NextResponse.json({ error: 'Sign in as a lecturer to continue.' }, { status: 401 }) }
  return { ok: true, lecturer: session.lecturer }
}
