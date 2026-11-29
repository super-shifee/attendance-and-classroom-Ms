import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { normalizeEthiopianPhone, sendSms } from '../lib/sms.ts'
import { sendOneSignal, sendOneSignalToAll } from '../lib/onesignal.ts'
import { authorizeNotificationAdmin } from '../lib/notification-admin.ts'

const originalFetch = globalThis.fetch
const originalApiKey = process.env.SMSHUB_API_KEY
const originalTestMode = process.env.SMSHUB_TEST_MODE
const originalOneSignalKey = process.env.ONESIGNAL_REST_API_KEY
const originalOneSignalApp = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID
const originalNotificationAdminSecret = process.env.NOTIFICATION_ADMIN_SECRET

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalApiKey === undefined) delete process.env.SMSHUB_API_KEY
  else process.env.SMSHUB_API_KEY = originalApiKey
  if (originalTestMode === undefined) delete process.env.SMSHUB_TEST_MODE
  else process.env.SMSHUB_TEST_MODE = originalTestMode
  if (originalOneSignalKey === undefined) delete process.env.ONESIGNAL_REST_API_KEY
  else process.env.ONESIGNAL_REST_API_KEY = originalOneSignalKey
  if (originalOneSignalApp === undefined) delete process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID
  else process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = originalOneSignalApp
  if (originalNotificationAdminSecret === undefined) delete process.env.NOTIFICATION_ADMIN_SECRET
  else process.env.NOTIFICATION_ADMIN_SECRET = originalNotificationAdminSecret
})

test('normalizes Ethio Telecom and Safaricom numbers to E.164', () => {
  assert.equal(normalizeEthiopianPhone('0914871347'), '+251914871347')
  assert.equal(normalizeEthiopianPhone('914871347'), '+251914871347')
  assert.equal(normalizeEthiopianPhone('251914871347'), '+251914871347')
  assert.equal(normalizeEthiopianPhone('+251 91 487 1347'), '+251914871347')
  assert.equal(normalizeEthiopianPhone('0712345678'), '+251712345678')
  assert.equal(normalizeEthiopianPhone('712345678'), '+251712345678')
  assert.equal(normalizeEthiopianPhone('251712345678'), '+251712345678')
})

test('rejects missing, malformed, and non-Ethiopian numbers', () => {
  assert.equal(normalizeEthiopianPhone(''), null)
  assert.equal(normalizeEthiopianPhone('091234'), null)
  assert.equal(normalizeEthiopianPhone('+12025550123'), null)
})

test('uses SMSHub test endpoint in test mode and never calls the live endpoint', async () => {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  process.env.SMSHUB_TEST_MODE = 'true'
  let calledUrl = ''
  let sentBody
  globalThis.fetch = async (url, init) => {
    calledUrl = String(url)
    sentBody = JSON.parse(init.body)
    return new Response(JSON.stringify({ status: 'success', data: { message_status: 'test_passed', would_send: true, credits_used: 0 }, request_id: 'req_mock' }), { status: 200 })
  }

  const result = await sendSms('0914871347', 'Class begins now.')

  assert.equal(calledUrl, 'https://smshub.et/api/test')
  assert.equal(sentBody.msisdn, '+251914871347')
  assert.equal(result.ok, true)
  assert.equal(result.providerStatus, 'TEST_PASSED')
  assert.equal(result.testMode, true)
  assert.equal(result.creditsUsed, 0)
})

test('uses SMSHub live route only when test mode is disabled (mock fetch prevents real SMS)', async () => {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  process.env.SMSHUB_TEST_MODE = 'false'
  let calledUrl = ''
  globalThis.fetch = async (url) => {
    calledUrl = String(url)
    return new Response(JSON.stringify({ status: 'success', data: { message_id: 'msg_mock', message_status: 'queued', network: 'safaricom', credits_used: 2 }, request_id: 'req_mock' }), { status: 200 })
  }

  const result = await sendSms('+251712345678', 'Your course starts now.')

  assert.equal(calledUrl, 'https://smshub.et/api/sms')
  assert.equal(result.ok, true)
  assert.equal(result.providerStatus, 'QUEUED')
  assert.equal(result.providerId, 'msg_mock')
  assert.equal(result.network, 'safaricom')
  assert.equal(result.creditsUsed, 2)
})

test('marks temporary provider responses retryable without sending real SMS', async () => {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  process.env.SMSHUB_TEST_MODE = 'true'
  globalThis.fetch = async () => new Response(JSON.stringify({ status: 'error', error_type: 'rate_limited', message: 'Try later.' }), { status: 429, headers: { 'Retry-After': '7' } })

  const result = await sendSms('0712345678', 'Test only.')

  assert.equal(result.ok, false)
  assert.equal(result.retryable, true)
  assert.equal(result.retryAfterSeconds, 7)
})

test('does not call the provider for an invalid or missing phone', async () => {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  let called = false
  globalThis.fetch = async () => { called = true; return new Response('{}') }

  const result = await sendSms('', 'Test only.')

  assert.equal(called, false)
  assert.equal(result.ok, false)
  assert.match(result.error, /Invalid Ethiopian mobile number/)
})

test('does not retry permanent SMSHub validation failures', async () => {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  process.env.SMSHUB_TEST_MODE = 'true'
  globalThis.fetch = async () => new Response(JSON.stringify({ status: 'error', error_type: 'invalid_msisdn', message: 'Invalid number.' }), { status: 422 })

  const result = await sendSms('0914871347', 'Test only.')

  assert.equal(result.ok, false)
  assert.equal(result.retryable, false)
  assert.match(result.error, /invalid_msisdn/)
})

test('does not call the provider when its key is missing', async () => {
  delete process.env.SMSHUB_API_KEY
  let called = false
  globalThis.fetch = async () => { called = true; return new Response('{}') }

  const result = await sendSms('0914871347', 'Test only.')

  assert.equal(called, false)
  assert.equal(result.ok, false)
  assert.match(result.error, /SMSHUB_API_KEY/)
})

test('keeps OneSignal credentials on the server and records a provider failure', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = 'app_test_mock'
  let authorization = ''
  globalThis.fetch = async (_url, init) => {
    authorization = init.headers.Authorization
    return new Response(JSON.stringify({ errors: ['subscription is invalid'] }), { status: 400 })
  }

  const result = await sendOneSignal('subscription-id', 'Class', 'Starting now')

  assert.equal(authorization, 'Key onesignal_test_mock')
  assert.equal(result.ok, false)
  assert.match(result.error, /subscription is invalid/)
  assert.equal(result.retryable, false)
})

test('marks temporary OneSignal failures retryable without a real request', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = 'app_test_mock'
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'temporary failure' }), { status: 503 })

  const result = await sendOneSignal('subscription-id', 'Class', 'Starting now')

  assert.equal(result.ok, false)
  assert.equal(result.retryable, true)
})

test('targets the OneSignal Subscribed Users segment for global push', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID = 'app_test_mock'
  let sentBody
  globalThis.fetch = async (_url, init) => {
    sentBody = JSON.parse(init.body)
    return new Response(JSON.stringify({ id: 'notification_mock' }), { status: 200 })
  }

  const result = await sendOneSignalToAll('Campus update', 'Class starts at 10.')

  assert.equal(result.ok, true)
  assert.deepEqual(sentBody.included_segments, ['Subscribed Users'])
  assert.equal(sentBody.target_channel, 'push')
  assert.equal(sentBody.app_id, 'app_test_mock')
  assert.equal(sentBody.headings.en, 'Campus update')
  assert.equal(sentBody.contents.en, 'Class starts at 10.')
})

test('requires the server-side notification admin secret and rejects cross-origin sends', () => {
  process.env.NOTIFICATION_ADMIN_SECRET = 'a'.repeat(40)
  const unauthorized = authorizeNotificationAdmin(new Request('https://attendly.example/api/notifications/broadcast'))
  assert.equal(unauthorized?.status, 401)

  const crossOrigin = authorizeNotificationAdmin(new Request('https://attendly.example/api/notifications/broadcast', {
    headers: { origin: 'https://attacker.example', authorization: `Bearer ${'a'.repeat(40)}` },
  }))
  assert.equal(crossOrigin?.status, 403)

  const authorized = authorizeNotificationAdmin(new Request('https://attendly.example/api/notifications/broadcast', {
    headers: { origin: 'https://attendly.example', authorization: `Bearer ${'a'.repeat(40)}` },
  }))
  assert.equal(authorized, null)
})
