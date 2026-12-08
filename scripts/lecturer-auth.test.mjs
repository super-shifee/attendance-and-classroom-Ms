import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../lib/password.ts'
import { readCookie, readLecturerSession, signLecturerSession, SESSION_TTL_SECONDS } from '../lib/lecturer-session.ts'
import { LOCKOUT_MS, MAX_FAILED_LOGIN_ATTEMPTS, SIGN_IN_IP_LIMIT, SIGN_IN_IP_WINDOW_MS, STUDENT_VERIFY_UGR_LIMIT, STUDENT_VERIFY_UGR_WINDOW_MS, fixedWindow, isLockedOut, isWithinLimit, isWithinSignInLimit, lockoutAfterFailure, retryAfterSeconds, signInWindow } from '../lib/login-throttle.ts'

test('network sign-in windows group attempts until the window ends', () => {
  const start = Date.UTC(2026, 11, 7, 12, 0, 0)

  assert.equal(signInWindow(start).startMs, signInWindow(start + SIGN_IN_IP_WINDOW_MS - 1).startMs)
  assert.notEqual(signInWindow(start).startMs, signInWindow(start + SIGN_IN_IP_WINDOW_MS).startMs)
  assert.equal(signInWindow(start).endsAt.getTime(), signInWindow(start + 1).endsAt.getTime())
})

test('student verification limits count attempts within their own windows', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0)

  assert.equal(isWithinLimit(STUDENT_VERIFY_UGR_LIMIT, STUDENT_VERIFY_UGR_LIMIT), true)
  assert.equal(isWithinLimit(STUDENT_VERIFY_UGR_LIMIT + 1, STUDENT_VERIFY_UGR_LIMIT), false)
  assert.equal(fixedWindow(STUDENT_VERIFY_UGR_WINDOW_MS, now).endsAt.getTime() > now, true)
})

test('network sign-in limit allows attempts up to the cap and blocks beyond it', () => {
  assert.equal(isWithinSignInLimit(SIGN_IN_IP_LIMIT), true)
  assert.equal(isWithinSignInLimit(SIGN_IN_IP_LIMIT + 1), false)
})

test('locks an account only once failures reach the limit', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0)

  assert.equal(lockoutAfterFailure(MAX_FAILED_LOGIN_ATTEMPTS - 1, now), null)
  assert.equal(lockoutAfterFailure(MAX_FAILED_LOGIN_ATTEMPTS, now).getTime(), now + LOCKOUT_MS)
})

test('reports lockouts only while they are in the future, with a retry delay', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0)
  const lockedUntil = new Date(now + 90_000)

  assert.equal(isLockedOut(lockedUntil, now), true)
  assert.equal(isLockedOut(lockedUntil, now + 90_001), false)
  assert.equal(isLockedOut(undefined, now), false)
  assert.equal(retryAfterSeconds(lockedUntil, now), 90)
})

const KEY = 'test-session-secret-value'
const USER_ID = '65a1b2c3d4e5f60718293a4b'

test('password hashes verify only the original password', async () => {
  const stored = await hashPassword('correct horse battery')

  assert.equal(stored.split('$').length, 6)
  assert.equal(await verifyPassword('correct horse battery', stored), true)
  assert.equal(await verifyPassword('wrong password', stored), false)
  assert.equal(await verifyPassword('anything', ''), false)
  assert.equal(await verifyPassword('anything', 'plaintext-not-a-hash'), false)
})

test('password hashes use a fresh salt each time', async () => {
  const first = await hashPassword('same password value')
  const second = await hashPassword('same password value')

  assert.notEqual(first, second)
})

test('session token round-trips the user id for the signed-in lecturer', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0)
  const token = signLecturerSession(USER_ID, now, KEY)

  assert.equal(readLecturerSession(token, now + 1000, KEY), USER_ID)
})

test('session token is rejected when tampered, expired, or signed with another key', () => {
  const now = Date.UTC(2026, 11, 7, 12, 0, 0)
  const token = signLecturerSession(USER_ID, now, KEY)
  const [payload, signature] = token.split('.')
  const forgedPayload = Buffer.from(JSON.stringify({ uid: '000000000000000000000000', exp: Math.floor(now / 1000) + 3600 })).toString('base64url')

  assert.equal(readLecturerSession(`${forgedPayload}.${signature}`, now, KEY), null)
  assert.equal(readLecturerSession(`${payload}x.${signature}`, now, KEY), null)
  assert.equal(readLecturerSession(token, now + (SESSION_TTL_SECONDS + 1) * 1000, KEY), null)
  assert.equal(readLecturerSession(token, now, 'different-key'), null)
  assert.equal(readLecturerSession(token, now, ''), null)
  assert.equal(readLecturerSession('', now, KEY), null)
})

test('sessions fail closed when no signing secret is configured', () => {
  assert.equal(signLecturerSession(USER_ID, Date.now(), ''), null)
})

test('reads the lecturer session cookie from a request cookie header', () => {
  const header = 'theme=dark; attendly_lecturer_session=abc.def; other=1'

  assert.equal(readCookie(header, 'attendly_lecturer_session'), 'abc.def')
  assert.equal(readCookie(header, 'missing'), '')
  assert.equal(readCookie(null, 'attendly_lecturer_session'), '')
})
