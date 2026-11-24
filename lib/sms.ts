export type SmsResult = { ok: boolean; providerId?: string; error?: string }

const configuration = {
  username: () => process.env.AFRICAS_TALKING_USERNAME?.trim(),
  apiKey: () => process.env.AFRICAS_TALKING_API_KEY?.trim(),
  senderId: () => process.env.AFRICAS_TALKING_SENDER_ID?.trim(),
}

export const smsConfigurationMessage = 'Set AFRICAS_TALKING_USERNAME, AFRICAS_TALKING_API_KEY, and AFRICAS_TALKING_SENDER_ID on the server.'

export function smsConfigured() {
  return Boolean(configuration.username() && configuration.apiKey() && configuration.senderId())
}

// To switch to AfroMessage or another Ethiopian gateway, replace this function's request and response parsing while keeping its sendSms(to, message) contract.
export async function sendSms(to: string, message: string): Promise<SmsResult> {
  if (!smsConfigured()) return { ok: false, error: `SMS gateway is not configured. ${smsConfigurationMessage}` }
  try {
    const body = new URLSearchParams({
      username: configuration.username()!,
      to,
      message,
      from: configuration.senderId()!,
      enqueue: '1',
    })
    const response = await fetch('https://api.africastalking.com/version1/messaging', {
      method: 'POST',
      headers: { apiKey: configuration.apiKey()!, accept: 'application/json', 'content-type': 'application/x-www-form-urlencoded' },
      body,
      cache: 'no-store',
    })
    const data = await response.json().catch(() => ({}))
    const recipient = data.SMSMessageData?.Recipients?.[0]
    if (!response.ok || !recipient || !String(recipient.statusCode ?? '').startsWith('2')) {
      return { ok: false, error: recipient?.status || data.errorMessage || data.message || `Africa's Talking returned ${response.status}.` }
    }
    return { ok: true, providerId: recipient.messageId }
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : 'Africa\'s Talking request failed.' }
  }
}

export function normalizeEthiopianPhone(value: unknown) {
  const digits = String(value ?? '').replace(/\D/g, '')
  if (/^09\d{8}$/.test(digits)) return `+251${digits.slice(1)}`
  if (/^9\d{8}$/.test(digits)) return `+251${digits}`
  if (/^2519\d{8}$/.test(digits)) return `+${digits}`
  return null
}
