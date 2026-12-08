import assert from 'node:assert/strict'
import { afterEach, test } from 'node:test'
import { normalizeEthiopianPhone, sendSms } from '../lib/sms.ts'
import { createVerify, generateKeyPairSync } from 'node:crypto'
import { createOneSignalIdentityToken, sendOneSignalToStudent } from '../lib/onesignal.ts'

const originalFetch = globalThis.fetch
const originalApiKey = process.env.SMSHUB_API_KEY
const originalTestMode = process.env.SMSHUB_TEST_MODE
const originalOneSignalKey = process.env.ONESIGNAL_REST_API_KEY
const originalOneSignalApp = process.env.ONESIGNAL_APP_ID
const originalBroadcastTestOnly = process.env.BROADCAST_TEST_ONLY
const originalTestPhone = process.env.TEST_PHONE_NUMBER

afterEach(() => {
  globalThis.fetch = originalFetch
  if (originalApiKey === undefined) delete process.env.SMSHUB_API_KEY
  else process.env.SMSHUB_API_KEY = originalApiKey
  if (originalTestMode === undefined) delete process.env.SMSHUB_TEST_MODE
  else process.env.SMSHUB_TEST_MODE = originalTestMode
  if (originalOneSignalKey === undefined) delete process.env.ONESIGNAL_REST_API_KEY
  else process.env.ONESIGNAL_REST_API_KEY = originalOneSignalKey
  if (originalOneSignalApp === undefined) delete process.env.ONESIGNAL_APP_ID
  else process.env.ONESIGNAL_APP_ID = originalOneSignalApp
  if (originalBroadcastTestOnly === undefined) delete process.env.BROADCAST_TEST_ONLY
  else process.env.BROADCAST_TEST_ONLY = originalBroadcastTestOnly
  if (originalTestPhone === undefined) delete process.env.TEST_PHONE_NUMBER
  else process.env.TEST_PHONE_NUMBER = originalTestPhone
})

function configureLiveSms({ broadcastTestOnly, testPhone }) {
  process.env.SMSHUB_API_KEY = 'sk_test_mock'
  process.env.SMSHUB_TEST_MODE = 'false'
  if (broadcastTestOnly === undefined) delete process.env.BROADCAST_TEST_ONLY
  else process.env.BROADCAST_TEST_ONLY = broadcastTestOnly
  if (testPhone === undefined) delete process.env.TEST_PHONE_NUMBER
  else process.env.TEST_PHONE_NUMBER = testPhone
}

function mockSmsHubRequests() {
  const requests = []
  globalThis.fetch = async (url, init) => {
    requests.push({ url: String(url), body: JSON.parse(init.body) })
    return new Response(JSON.stringify({ status: 'success', data: { message_id: 'msg_guard', message_status: 'queued' }, request_id: 'req_guard' }), { status: 200 })
  }
  return requests
}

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
  process.env.BROADCAST_TEST_ONLY = 'false'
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

test('BROADCAST_TEST_ONLY blocks live SMS to every number except TEST_PHONE_NUMBER', async () => {
  configureLiveSms({ broadcastTestOnly: 'true', testPhone: '0912345678' })
  const requests = mockSmsHubRequests()

  const result = await sendSms('0914871347', 'Class starts now.')

  assert.equal(requests.length, 0)
  assert.equal(result.ok, false)
  assert.equal(result.retryable, false)
  assert.match(result.error, /BROADCAST_TEST_ONLY/)
  assert.doesNotMatch(result.error, /914871347|\+251/)
})

test('BROADCAST_TEST_ONLY allows live SMS to TEST_PHONE_NUMBER in any accepted format', async () => {
  configureLiveSms({ broadcastTestOnly: 'true', testPhone: '+251 91 234 5678' })
  const requests = mockSmsHubRequests()

  const result = await sendSms('912345678', 'Test message.')

  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://smshub.et/api/sms')
  assert.equal(requests[0].body.msisdn, '+251912345678')
  assert.equal(result.ok, true)
})

test('BROADCAST_TEST_ONLY is enforced when unset and blocks everything if TEST_PHONE_NUMBER is missing or invalid', async () => {
  configureLiveSms({ broadcastTestOnly: undefined, testPhone: '0912345678' })
  const unsetRequests = mockSmsHubRequests()
  const unset = await sendSms('0914871347', 'Class starts now.')

  for (const testPhone of ['', 'not-a-number']) {
    configureLiveSms({ broadcastTestOnly: 'true', testPhone })
    const requests = mockSmsHubRequests()
    const result = await sendSms('0912345678', 'Test message.')
    assert.equal(requests.length, 0, `no live request when TEST_PHONE_NUMBER=${JSON.stringify(testPhone)}`)
    assert.equal(result.ok, false)
  }

  assert.equal(unsetRequests.length, 0)
  assert.equal(unset.ok, false)
  assert.match(unset.error, /BROADCAST_TEST_ONLY/)
})

test('BROADCAST_TEST_ONLY=false keeps live sends to any valid number', async () => {
  configureLiveSms({ broadcastTestOnly: 'false', testPhone: '0912345678' })
  const requests = mockSmsHubRequests()

  const result = await sendSms('0914871347', 'Class starts now.')

  assert.equal(requests.length, 1)
  assert.equal(requests[0].body.msisdn, '+251914871347')
  assert.equal(result.ok, true)
})

test('the live-send restriction does not change SMSHub test-mode routing', async () => {
  configureLiveSms({ broadcastTestOnly: 'true', testPhone: '0912345678' })
  process.env.SMSHUB_TEST_MODE = 'true'
  const requests = mockSmsHubRequests()

  const result = await sendSms('0914871347', 'Class starts now.')

  assert.equal(requests.length, 1)
  assert.equal(requests[0].url, 'https://smshub.et/api/test')
  assert.equal(result.ok, true)
  assert.equal(result.testMode, true)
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

test('targets verified students by external ID and keeps the REST key server-side', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.ONESIGNAL_APP_ID = 'app_test_mock'
  let request
  globalThis.fetch = async (url, init) => {
    request = { url, init, body: JSON.parse(init.body) }
    return new Response(JSON.stringify({ id: 'notification-123', recipients: 1 }), { status: 200 })
  }

  const result = await sendOneSignalToStudent('UGR1234', 'Class', 'Starting now')

  assert.equal(request.url, 'https://api.onesignal.com/notifications')
  assert.equal(request.init.headers.Authorization, 'Key onesignal_test_mock')
  assert.deepEqual(request.body.include_aliases, { external_id: ['UGR1234'] })
  assert.equal(request.body.target_channel, 'push')
  assert.equal('include_subscription_ids' in request.body, false)
  assert.deepEqual(result, { status: 'ACCEPTED', providerId: 'notification-123' })
})

test('reports students without an active OneSignal subscription as skipped, not sent', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.ONESIGNAL_APP_ID = 'app_test_mock'
  globalThis.fetch = async () => new Response(JSON.stringify({ id: 'notification-empty', recipients: 0 }), { status: 200 })
  const emptyAudience = await sendOneSignalToStudent('UGR1234', 'Class', 'Starting now')

  globalThis.fetch = async () => new Response(JSON.stringify({ errors: { invalid_aliases: { external_id: ['UGR9999'] } } }), { status: 400 })
  const unknownStudent = await sendOneSignalToStudent('UGR9999', 'Class', 'Starting now')

  assert.equal(emptyAudience.status, 'NO_SUBSCRIPTION')
  assert.equal(unknownStudent.status, 'NO_SUBSCRIPTION')
})

test('records a provider rejection as a non-retryable failure', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.ONESIGNAL_APP_ID = 'app_test_mock'
  globalThis.fetch = async () => new Response(JSON.stringify({ errors: ['Invalid app_id'] }), { status: 400 })

  const result = await sendOneSignalToStudent('UGR1234', 'Class', 'Starting now')

  assert.equal(result.status, 'FAILED')
  assert.match(result.error, /Invalid app_id/)
  assert.equal(result.retryable, false)
})

test('marks temporary OneSignal failures retryable', async () => {
  process.env.ONESIGNAL_REST_API_KEY = 'onesignal_test_mock'
  process.env.ONESIGNAL_APP_ID = 'app_test_mock'
  globalThis.fetch = async () => new Response(JSON.stringify({ message: 'temporary failure' }), { status: 503 })

  const result = await sendOneSignalToStudent('UGR1234', 'Class', 'Starting now')

  assert.equal(result.status, 'FAILED')
  assert.equal(result.retryable, true)
})

test('signs an ES256 identity token bound to the verified UGR', async () => {
  const { privateKey, publicKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' })
  process.env.ONESIGNAL_APP_ID = 'app_test_mock'
  process.env.ONESIGNAL_IDENTITY_VERIFICATION_KEY = privateKey.export({ type: 'pkcs8', format: 'pem' }).toString().replace(/\n/g, '\\n')

  const token = createOneSignalIdentityToken('UGR1234')
  const [header, payload, signature] = token.split('.')
  const verifier = createVerify('SHA256').update(`${header}.${payload}`)

  assert.equal(JSON.parse(Buffer.from(header, 'base64url').toString()).alg, 'ES256')
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url').toString()).identity.external_id, 'UGR1234')
  assert.equal(JSON.parse(Buffer.from(payload, 'base64url').toString()).iss, 'app_test_mock')
  assert.equal(verifier.verify({ key: publicKey, dsaEncoding: 'ieee-p1363' }, Buffer.from(signature, 'base64url')), true)
  delete process.env.ONESIGNAL_IDENTITY_VERIFICATION_KEY
  assert.equal(createOneSignalIdentityToken('UGR1234'), null)
})
