import { createSign } from 'node:crypto'

export type PushStatus = 'ACCEPTED' | 'NO_SUBSCRIPTION' | 'FAILED'
export type PushResult = { status: PushStatus; providerId?: string; error?: string; retryable?: boolean }
export type PushDeliveryReport = { successful: number; failed: number; errored: number; received: number; remaining: number | null }
export type PushDeliveryLookup = { ok: true; report: PushDeliveryReport } | { ok: false; error: string; retryable: boolean }

const ONESIGNAL_API_URL = 'https://api.onesignal.com'
const REQUEST_TIMEOUT_MS = 15_000
const IDENTITY_TOKEN_TTL_SECONDS = 15 * 60

export const pushConfigurationMessage = 'Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only Vercel environment variables.'

function credentials() {
  return {
    apiKey: process.env.ONESIGNAL_REST_API_KEY?.trim() || '',
    appId: process.env.ONESIGNAL_APP_ID?.trim() || '',
  }
}

export function pushConfigured() {
  const { apiKey, appId } = credentials()
  return Boolean(apiKey && appId)
}

function describeErrors(errors: unknown, fallback: string) {
  if (Array.isArray(errors)) return errors.map(String).join('; ') || fallback
  if (typeof errors === 'string') return errors || fallback
  if (errors && typeof errors === 'object') return JSON.stringify(errors)
  return fallback
}

const isUnknownAliasResponse = (errors: unknown) => /invalid_aliases|not subscribed/i.test(JSON.stringify(errors ?? null))
const count = (value: unknown) => (Number.isFinite(Number(value)) ? Number(value) : 0)

export async function sendOneSignalToStudent(externalId: string, title: string, message: string): Promise<PushResult> {
  const { apiKey, appId } = credentials()
  if (!apiKey || !appId) return { status: 'FAILED', error: pushConfigurationMessage }

  try {
    const response = await fetch(`${ONESIGNAL_API_URL}/notifications`, {
      method: 'POST',
      headers: { Authorization: `Key ${apiKey}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        app_id: appId,
        target_channel: 'push',
        include_aliases: { external_id: [externalId] },
        headings: { en: title },
        contents: { en: message },
      }),
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    const data = await response.json().catch(() => ({}))

    if (response.ok && data.id && !data.errors) {
      if (Number(data.recipients) === 0) {
        return { status: 'NO_SUBSCRIPTION', error: 'No active browser push subscription is linked to this student.' }
      }
      return { status: 'ACCEPTED', providerId: String(data.id) }
    }
    if (isUnknownAliasResponse(data.errors)) {
      return { status: 'NO_SUBSCRIPTION', error: 'This student has not enabled push notifications on OneSignal.' }
    }
    return {
      status: 'FAILED',
      error: describeErrors(data.errors, data.message || `OneSignal returned HTTP ${response.status}.`),
      retryable: response.status === 429 || response.status >= 500,
    }
  } catch (cause) {
    return { status: 'FAILED', error: cause instanceof Error ? cause.message : 'OneSignal request failed.', retryable: true }
  }
}

export async function fetchOneSignalDelivery(providerId: string): Promise<PushDeliveryLookup> {
  const { apiKey, appId } = credentials()
  if (!apiKey || !appId) return { ok: false, error: pushConfigurationMessage, retryable: false }

  try {
    const url = `${ONESIGNAL_API_URL}/notifications/${encodeURIComponent(providerId)}?app_id=${encodeURIComponent(appId)}`
    const response = await fetch(url, {
      headers: { Authorization: `Key ${apiKey}`, Accept: 'application/json' },
      cache: 'no-store',
      signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    })
    const data = await response.json().catch(() => ({}))
    if (!response.ok || data.errors) {
      return {
        ok: false,
        error: describeErrors(data.errors, `OneSignal returned HTTP ${response.status}.`),
        retryable: response.status === 429 || response.status >= 500,
      }
    }
    return {
      ok: true,
      report: {
        successful: count(data.successful),
        failed: count(data.failed),
        errored: count(data.errored),
        received: count(data.received),
        remaining: data.remaining == null ? null : count(data.remaining),
      },
    }
  } catch (cause) {
    return { ok: false, error: cause instanceof Error ? cause.message : 'OneSignal delivery lookup failed.', retryable: true }
  }
}

export function createOneSignalIdentityToken(externalId: string): string | null {
  const appId = process.env.ONESIGNAL_APP_ID?.trim()
  const privateKey = process.env.ONESIGNAL_IDENTITY_VERIFICATION_KEY?.trim()
  if (!appId || !privateKey) return null

  const encodeSegment = (value: unknown) => Buffer.from(JSON.stringify(value)).toString('base64url')
  const signingInput = [
    encodeSegment({ alg: 'ES256', typ: 'JWT' }),
    encodeSegment({
      iss: appId,
      exp: Math.floor(Date.now() / 1000) + IDENTITY_TOKEN_TTL_SECONDS,
      identity: { external_id: externalId },
    }),
  ].join('.')
  const signature = createSign('SHA256')
    .update(signingInput)
    .sign({ key: privateKey.replace(/\\n/g, '\n'), dsaEncoding: 'ieee-p1363' })
    .toString('base64url')
  return `${signingInput}.${signature}`
}
