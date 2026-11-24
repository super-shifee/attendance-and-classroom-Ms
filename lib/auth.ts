import { createHash, randomBytes, scrypt as scryptCallback, timingSafeEqual } from 'node:crypto'
import { cookies } from 'next/headers'
import { connectDb, User, UserSession } from '@/lib/models'

function deriveKey(password: string, salt: Buffer, keyLength: number) {
  return new Promise<Buffer>((resolve, reject) => {
    scryptCallback(password, salt, keyLength, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 }, (error, key) => {
      if (error) reject(error)
      else resolve(key)
    })
  })
}
export const SESSION_COOKIE = 'attendly_session'
const SESSION_DURATION_MS = 1000 * 60 * 60 * 24 * 7
const PASSWORD_HASH_PREFIX = 'scrypt.v1'

export type StaffRole = 'LECTURER' | 'ADMIN'
export type StaffUser = { id: string; name: string; email: string; role: StaffRole }

export async function hashPassword(password: string) {
  const salt = randomBytes(16)
  const derivedKey = await deriveKey(password, salt, 64)
  return `${PASSWORD_HASH_PREFIX}$${salt.toString('hex')}$${derivedKey.toString('hex')}`
}

export async function verifyPassword(password: string, storedHash: string) {
  const [version, saltHex, keyHex, extra] = storedHash.split('$')
  if (version !== PASSWORD_HASH_PREFIX || !saltHex || !keyHex || extra || !/^[a-f\d]{32}$/i.test(saltHex) || !/^[a-f\d]{128}$/i.test(keyHex)) return false
  const expected = Buffer.from(keyHex, 'hex')
  const actual = await deriveKey(password, Buffer.from(saltHex, 'hex'), expected.length)
  return timingSafeEqual(actual, expected)
}

export function isSameOriginRequest(request: Request) {
  const originHeader = request.headers.get('origin')
  const host = request.headers.get('host')
  if (!originHeader || !host) return false
  try {
    const origin = new URL(originHeader)
    return origin.host === host && (origin.protocol === 'https:' || process.env.NODE_ENV === 'development' && origin.protocol === 'http:')
  } catch {
    return false
  }
}

export function safeSecretEquals(candidate: string, expected: string) {
  const candidateHash = createHash('sha256').update(candidate).digest()
  const expectedHash = createHash('sha256').update(expected).digest()
  return timingSafeEqual(candidateHash, expectedHash)
}

export async function createUserSession(userId: string) {
  await connectDb()
  const token = randomBytes(32).toString('base64url')
  await UserSession.create({
    userId,
    tokenHash: createHash('sha256').update(token).digest('hex'),
    expiresAt: new Date(Date.now() + SESSION_DURATION_MS),
  })
  return token
}

export async function getCurrentStaff(): Promise<StaffUser | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value
  if (!token || token.length > 128) return null
  await connectDb()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  const session = await UserSession.findOne({ tokenHash, expiresAt: { $gt: new Date() } }).select('userId').lean()
  if (!session) return null
  const user = await User.findById(session.userId).select('_id name email role').lean()
  if (!user || (user.role !== 'LECTURER' && user.role !== 'ADMIN')) return null
  return { id: String(user._id), name: user.name, email: user.email, role: user.role }
}

export async function revokeUserSession(token: string | undefined) {
  if (!token || token.length > 128) return
  await connectDb()
  const tokenHash = createHash('sha256').update(token).digest('hex')
  await UserSession.deleteOne({ tokenHash })
}

export function sessionCookieOptions() {
  const development = process.env.NODE_ENV === 'development'
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production' || development,
    sameSite: development ? ('none' as const) : ('lax' as const),
    path: '/',
    maxAge: SESSION_DURATION_MS / 1000,
  }
}
