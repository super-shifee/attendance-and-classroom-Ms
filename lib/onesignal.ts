export type PushResult = { ok: boolean; providerId?: string; error?: string; retryable?: boolean }

export const pushConfigured = () => Boolean(process.env.ONESIGNAL_REST_API_KEY?.trim() && process.env.ONESIGNAL_APP_ID?.trim())

export async function sendOneSignal(subscriptionId: string, title: string, message: string): Promise<PushResult> {
  const apiKey = process.env.ONESIGNAL_REST_API_KEY?.trim()
  const appId = process.env.ONESIGNAL_APP_ID?.trim()
  if (!apiKey || !appId) return { ok: false, error: 'Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only environment variables.' }

  try {
    const response = await fetch('https://api.onesignal.com/notifications', {
      method: 'POST',
      headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: appId,
        include_subscription_ids: [subscriptionId],
        headings: { en: title },
        contents: { en: message },
      }),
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
