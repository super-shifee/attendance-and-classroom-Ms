export type SmsResult = { ok: boolean; providerId?: string; error?: string }

export function smsConfigured() {
  return Boolean(process.env.SMS_PROVIDER && process.env.SMS_API_URL && process.env.SMS_API_TOKEN && process.env.SMS_SENDER_ID)
}

export async function sendSms(to: string, message: string): Promise<SmsResult> {
  if (!smsConfigured()) return { ok: false, error: 'SMS gateway is not configured.' }
  try {
    const response = await fetch(process.env.SMS_API_URL!, {
      method: 'POST',
      headers: { authorization: `Bearer ${process.env.SMS_API_TOKEN}`, 'content-type': 'application/json' },
      body: JSON.stringify({ to, message, senderId: process.env.SMS_SENDER_ID, provider: process.env.SMS_PROVIDER }),
      cache: 'no-store',
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok) return { ok: false, error: data.error || data.message || `SMS provider returned ${response.status}.` }
    return { ok: true, providerId: data.id || data.messageId || data.reference }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'SMS provider request failed.' }
  }
}

export function normalizeEthiopianPhone(value: unknown) {
  const digits = String(value ?? '').replace(/[^\d+]/g, '')
  if (/^09\d{8}$/.test(digits)) return `+251${digits.slice(1)}`
  if (/^2519\d{8}$/.test(digits)) return `+${digits}`
  if (/^\+2519\d{8}$/.test(digits)) return digits
  return null
}
