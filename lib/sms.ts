export type SmsDeliveryStatus = 'QUEUED' | 'SENT' | 'DELIVERED' | 'FAILED' | 'TEST_PASSED'
export type SmsResult = {
  ok: boolean
  providerId?: string
  providerStatus?: SmsDeliveryStatus
  network?: 'ethio' | 'safaricom'
  creditsUsed?: number
  requestId?: string
  error?: string
  retryable?: boolean
  retryAfterSeconds?: number
  testMode?: boolean
}

const SMSHUB_BASE_URL = 'https://smshub.et'
const apiKey = () => process.env.SMSHUB_API_KEY?.trim()
export const smsTestMode = () => process.env.SMSHUB_TEST_MODE?.trim().toLowerCase() !== 'false'
export const broadcastTestOnly = () => process.env.BROADCAST_TEST_ONLY?.trim().toLowerCase() !== 'false'
export const broadcastTestPhone = () => normalizeEthiopianPhone(process.env.TEST_PHONE_NUMBER)

// Live SMS is limited to TEST_PHONE_NUMBER while BROADCAST_TEST_ONLY is on; an unset or invalid test number blocks everything.
export function liveSmsRestriction(normalizedPhone: string): string | null {
  if (!broadcastTestOnly()) return null
  if (broadcastTestPhone() === normalizedPhone) return null
  return 'Blocked by BROADCAST_TEST_ONLY: live SMS is limited to TEST_PHONE_NUMBER.'
}
export const smsConfigurationMessage = 'Set SMSHUB_API_KEY as a server-only Vercel environment variable.'

export function smsConfigured() {
  return Boolean(apiKey())
}

export function normalizeEthiopianPhone(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (/^0[79]\d{8}$/.test(digits)) return `+251${digits.slice(1)}`
  if (/^[79]\d{8}$/.test(digits)) return `+251${digits}`
  if (/^251[79]\d{8}$/.test(digits)) return `+${digits}`
  return null
}

export function isValidEthiopianPhone(value: unknown) {
  return normalizeEthiopianPhone(value) !== null
}

export async function sendSms(to: string, text: string): Promise<SmsResult> {
  const normalizedPhone = normalizeEthiopianPhone(to)
  if (!normalizedPhone) return { ok: false, error: 'Invalid Ethiopian mobile number. Use 09xxxxxxxx or 07xxxxxxxx.' }
  if (!apiKey()) return { ok: false, error: smsConfigurationMessage }
  if (!text.trim()) return { ok: false, error: 'SMS text cannot be empty.' }

  const testMode = smsTestMode()
  const restriction = testMode ? null : liveSmsRestriction(normalizedPhone)
  if (restriction) return { ok: false, error: restriction, retryable: false, testMode }
  try {
    const response = await fetch(`${SMSHUB_BASE_URL}${testMode ? '/api/test' : '/api/sms'}`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${apiKey()}`, 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ msisdn: normalizedPhone, text }),
      cache: 'no-store',
      signal: AbortSignal.timeout(20_000),
    })
    const body = await response.json().catch(() => ({}))
    const data = body?.data ?? {}
    const requestId = String(body?.request_id || response.headers.get('X-Request-Id') || '') || undefined
    if (response.ok && body?.status === 'success') {
      return {
        ok: true,
        providerId: testMode ? undefined : String(data.message_id || '') || undefined,
        providerStatus: testMode ? 'TEST_PASSED' : 'QUEUED',
        network: data.network === 'safaricom' ? 'safaricom' : data.network === 'ethio' ? 'ethio' : undefined,
        creditsUsed: Number.isFinite(data.credits_used) ? Number(data.credits_used) : undefined,
        requestId,
        testMode,
      }
    }
    const status = response.status
    const retryable = [429, 500, 502, 503].includes(status)
    const retryAfterSeconds = Number(response.headers.get('Retry-After') || 0) || undefined
    return {
      ok: false,
      error: `${String(body?.error_type || `http_${status}`)}: ${String(body?.message || response.statusText || 'SMSHub request failed.')}`,
      requestId,
      retryable,
      retryAfterSeconds,
      testMode,
    }
  } catch (cause) {
    return {
      ok: false,
      error: cause instanceof Error ? cause.message : 'SMSHub request failed.',
      retryable: true,
      testMode,
    }
  }
}

export async function getSmsHubMessage(messageId: string): Promise<{ status: string; deliveryReport?: string | null; error?: string; requestId?: string }> {
  if (!apiKey()) return { status: 'unknown', error: smsConfigurationMessage }
  try {
    const response = await fetch(`${SMSHUB_BASE_URL}/api/messages/${encodeURIComponent(messageId)}`, {
      headers: { Authorization: `Bearer ${apiKey()}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    })
    const body = await response.json().catch(() => ({}))
    if (!response.ok || body?.status !== 'success') return { status: 'unknown', error: body?.message || `SMSHub returned ${response.status}.`, requestId: body?.request_id }
    return {
      status: String(body.data?.message_status || 'queued'),
      deliveryReport: body.data?.delivery_report?.status ?? null,
      requestId: body.request_id,
    }
  } catch (cause) {
    return { status: 'unknown', error: cause instanceof Error ? cause.message : 'SMSHub status request failed.' }
  }
}
