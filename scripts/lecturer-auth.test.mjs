import assert from 'node:assert/strict'
import { test } from 'node:test'
import { hashPassword, verifyPassword } from '../lib/password.ts'
import { readCookie, readLecturerSession, signLecturerSession, SESSION_TTL_SECONDS } from '../lib/lecturer-session.ts'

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
