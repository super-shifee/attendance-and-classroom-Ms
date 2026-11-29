export type PushResult = { ok: boolean; providerId?: string; error?: string; retryable?: boolean }

const oneSignalAppId = () => process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID?.trim()
const oneSignalApiKey = () => process.env.ONESIGNAL_REST_API_KEY?.trim()

export const pushConfigured = () => Boolean(oneSignalApiKey() && oneSignalAppId())

function missingConfiguration(): PushResult {
  return { ok: false, error: 'Set NEXT_PUBLIC_ONESIGNAL_APP_ID and ONESIGNAL_REST_API_KEY in the project environment. The REST API key must remain server-only.' }
}

async function requestOneSignal(body: Record<string, unknown>): Promise<PushResult> {
  const apiKey = oneSignalApiKey()
  const appId = oneSignalAppId()
  if (!apiKey || !appId) return missingConfiguration()

  try {
    const response = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({ app_id: appId, ...body }),
      cache: 'no-store',
      signal: AbortSignal.timeout(15_000),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || !data.id || data.errors) {
      const reason = Array.isArray(data.errors) ? data.errors.join('; ') : typeof data.errors === 'string' ? data.errors : data.errors ? JSON.stringify(data.errors) : data.message
      return { ok: false, error: String(reason || `OneSignal returned ${response.status}.`), retryable: response.status === 429 || response.status >= 500 }
    }
    return { ok: true, providerId: String(data.id) }
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'OneSignal request failed.', retryable: true }
  }
}

export async function sendOneSignal(subscriptionId: string, title: string, message: string): Promise<PushResult> {
  if (!oneSignalApiKey() || !oneSignalAppId()) return missingConfiguration()
  return requestOneSignal({
    include_subscription_ids: [subscriptionId],
    headings: { en: title },
    contents: { en: message },
  })
}

export async function sendOneSignalToAll(title: string, message: string): Promise<PushResult> {
  if (!oneSignalApiKey() || !oneSignalAppId()) return missingConfiguration()
  return requestOneSignal({
    included_segments: ['Subscribed Users'],
    target_channel: 'push',
    headings: { en: title },
    contents: { en: message },
  })
}
