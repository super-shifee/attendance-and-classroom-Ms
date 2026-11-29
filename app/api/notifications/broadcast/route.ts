import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authorizeNotificationAdmin } from '@/lib/notification-admin'
import { pushConfigured, sendOneSignalToAll } from '@/lib/onesignal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const requestSchema = z.object({
  title: z.string().trim().min(1).max(160),
  message: z.string().trim().min(1).max(1000),
})

export async function POST(request: Request) {
  const authorizationError = authorizeNotificationAdmin(request)
  if (authorizationError) return authorizationError

  if (!pushConfigured()) {
    return NextResponse.json({ error: 'Set NEXT_PUBLIC_ONESIGNAL_APP_ID and server-only ONESIGNAL_REST_API_KEY in the project environment.' }, { status: 503 })
  }

  let payload: unknown
  try {
    payload = await request.json()
  } catch {
    return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 })
  }

  const parsed = requestSchema.safeParse(payload)
  if (!parsed.success) {
    return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Enter a title and message.' }, { status: 400 })
  }

  const result = await sendOneSignalToAll(parsed.data.title, parsed.data.message)
  if (!result.ok) {
    return NextResponse.json({ error: result.error || 'OneSignal could not accept the notification.' }, { status: result.retryable ? 503 : 502 })
  }

  return NextResponse.json({ accepted: true, providerId: result.providerId, message: 'OneSignal accepted the notification for all subscribed users.' }, { status: 202 })
}
