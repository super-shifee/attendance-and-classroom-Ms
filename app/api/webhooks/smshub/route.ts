import { createHmac, timingSafeEqual } from 'node:crypto'
import { NextResponse } from 'next/server'
import { getSql } from '@/lib/db'
import { refreshCampaignStatus } from '@/lib/notification-status'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function isValidSignature(rawBody: string, header: string, secret: string) {
  const match = /^t=(\d+),v1=([a-f\d]{64})$/i.exec(header.trim())
  if (!match) return false
  const timestamp = Number(match[1])
  if (!Number.isFinite(timestamp) || Math.abs(Date.now() / 1000 - timestamp) > 300) return false
  const expected = createHmac('sha256', secret).update(`${match[1]}.${rawBody}`).digest()
  const received = Buffer.from(match[2], 'hex')
  return expected.length === received.length && timingSafeEqual(expected, received)
}

function statusForEvent(type: string) {
  if (type === 'message.delivered') return 'DELIVERED'
  if (type === 'message.sent') return 'SENT'
  if (type === 'message.failed' || type === 'message.undelivered') return 'FAILED'
  return null
}

const priority: Record<string, number> = { PENDING: 0, SENDING: 1, QUEUED: 2, SENT: 3, FAILED: 4, DELIVERED: 5, TEST_PASSED: 5, SKIPPED: 5 }

export async function POST(request: Request) {
  const secret = process.env.SMSHUB_WEBHOOK_SECRET?.trim()
  if (!secret) return NextResponse.json({ error: 'SMSHub webhook secret is not configured.' }, { status: 503 })
  const rawBody = await request.text()
  if (!isValidSignature(rawBody, request.headers.get('x-smshub-signature') || '', secret)) {
    return NextResponse.json({ error: 'Invalid SMSHub webhook signature.' }, { status: 401 })
  }

  let event: any
  try { event = JSON.parse(rawBody) } catch { return NextResponse.json({ error: 'Webhook body must be valid JSON.' }, { status: 400 }) }
  const eventId = request.headers.get('x-smshub-delivery') || String(event?.id || '')
  const eventType = request.headers.get('x-smshub-event') || String(event?.type || '')
  const messageId = String(event?.data?.message_id || '')
  const nextStatus = statusForEvent(eventType)
  if (!eventId || !eventType) return NextResponse.json({ error: 'Webhook event headers are missing.' }, { status: 400 })
  if (!nextStatus) return NextResponse.json({ received: true })
  if (!messageId) return NextResponse.json({ error: 'Webhook message ID is missing.' }, { status: 400 })

  try {
    const sql = getSql()
    const [delivery] = await sql`select id, campaign_id, student_id, status, webhook_delivery_ids from public.sms_deliveries where provider_message_id = ${messageId} limit 1`
    if (!delivery) return NextResponse.json({ error: 'Delivery record is not available yet.' }, { status: 503 })
    if ((delivery.webhook_delivery_ids ?? []).includes(eventId)) return NextResponse.json({ received: true, duplicate: true })

    const currentStatus = String(delivery.status)
    const resolvedStatus = (priority[currentStatus] ?? 0) > (priority[nextStatus] ?? 0) ? currentStatus : nextStatus
    const eventDate = new Date(event?.created || Date.now())
    const occurredAt = Number.isNaN(eventDate.getTime()) ? new Date() : eventDate
    const errorMessage = nextStatus === 'FAILED' ? String(event?.data?.error || event?.data?.message || 'SMSHub reported delivery failure.') : null
    await sql`update public.sms_deliveries set
        status = ${resolvedStatus},
        sent_at = case when ${resolvedStatus} in ('SENT', 'DELIVERED') then ${occurredAt} else sent_at end,
        delivered_at = case when ${resolvedStatus} = 'DELIVERED' then ${occurredAt} else delivered_at end,
        error_message = coalesce(${errorMessage}, error_message),
        webhook_delivery_ids = array_append(webhook_delivery_ids, ${eventId})
      where id = ${delivery.id} and not (${eventId} = any(webhook_delivery_ids))`
    await sql`update public.notification_recipients
      set sms_status = ${resolvedStatus}, sms_error = coalesce(${errorMessage}, sms_error)
      where campaign_id = ${delivery.campaign_id} and student_id = ${delivery.student_id}`
    await refreshCampaignStatus(String(delivery.campaign_id))
    return NextResponse.json({ received: true })
  } catch (error) {
    console.error('[smshub] webhook update failed', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Webhook event could not be processed.' }, { status: 503 })
  }
}
