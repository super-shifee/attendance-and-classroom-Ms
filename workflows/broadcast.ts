import { sleep } from 'workflow'
import { getSql } from '@/lib/db'
import { refreshCampaignStatus } from '@/lib/notification-status'
import { getSmsHubMessage, sendSms, type SmsResult } from '@/lib/sms'
import { sendOneSignal, type PushResult } from '@/lib/onesignal'

type SmsAttempt = { ok: boolean; providerId?: string; providerStatus?: string; network?: string; creditsUsed?: number; requestId?: string; error?: string; retryable?: boolean; retryAfterSeconds?: number; testMode?: boolean }
type SmsJob = { id: string; phone: string; text: string }
type PushJob = { studentId: string; subscriptionId: string; title: string; message: string }

async function loadCampaignStep(campaignId: string) {
  'use step'
  const sql = getSql()
  const [campaign] = await sql`select channel, title, message from public.notifications where id = ${campaignId} limit 1`
  if (!campaign) return null
  return { channel: campaign.channel, title: campaign.title, message: campaign.message }
}

async function loadPendingSmsStep(campaignId: string): Promise<SmsJob[]> {
  'use step'
  const sql = getSql()
  const pending = await sql`select id, recipient_phone, message from public.sms_deliveries
    where campaign_id = ${campaignId} and status = 'PENDING' order by created_at asc`
  return pending.map((delivery: any) => ({ id: String(delivery.id), phone: delivery.recipient_phone, text: delivery.message }))
}

async function claimSmsAttemptStep(deliveryId: string) {
  'use step'
  const sql = getSql()
  const [delivery] = await sql`update public.sms_deliveries
    set status = 'SENDING', last_attempt_at = now(), next_attempt_at = null, attempts = attempts + 1
    where id = ${deliveryId} and status = 'PENDING'
    returning recipient_phone, message, attempts`
  return delivery ? { phone: delivery.recipient_phone, text: delivery.message, attempts: delivery.attempts } : null
}

async function sendSmsAttemptStep(phone: string, text: string): Promise<SmsAttempt> {
  'use step'
  return sendSms(phone, text)
}

async function persistSmsAttemptStep(deliveryId: string, result: SmsAttempt, attempts: number) {
  'use step'
  const sql = getSql()
  const [delivery] = await sql`select campaign_id, student_id from public.sms_deliveries where id = ${deliveryId} limit 1`
  if (!delivery) return { retry: false }
  const maxAttempts = 4
  const shouldRetry = !result.ok && result.retryable === true && attempts < maxAttempts
  let status: string
  let nextAttemptAt: Date | null = null
  let delaySeconds: number | undefined
  if (result.ok) {
    status = result.providerStatus === 'TEST_PASSED' ? 'TEST_PASSED' : 'QUEUED'
  } else if (shouldRetry) {
    delaySeconds = Math.min(result.retryAfterSeconds || 2 ** attempts, 900)
    nextAttemptAt = new Date(Date.now() + delaySeconds * 1000)
    status = 'PENDING'
  } else {
    status = 'FAILED'
  }
  await sql`update public.sms_deliveries set
      status = ${status},
      provider_message_id = ${result.providerId || ''},
      provider_request_id = ${result.requestId || ''},
      provider_network = ${result.network || ''},
      credits_used = ${result.creditsUsed ?? 0},
      error_message = ${result.error ? `${result.error}${result.requestId ? ` (request ${result.requestId})` : ''}` : ''},
      next_attempt_at = ${nextAttemptAt},
      sent_at = case when ${status} in ('QUEUED', 'TEST_PASSED') then now() else sent_at end
    where id = ${deliveryId}`
  if (delivery.student_id) {
    await sql`update public.notification_recipients
      set sms_status = ${status}, sms_provider_message_id = ${result.providerId ?? null}, sms_error = ${result.error ?? null}
      where campaign_id = ${delivery.campaign_id} and student_id = ${delivery.student_id}`
  }
  return { retry: shouldRetry, delaySeconds, providerId: result.providerId, testMode: result.testMode }
}

async function loadPushJobsStep(campaignId: string): Promise<PushJob[]> {
  'use step'
  const sql = getSql()
  const [campaign] = await sql`select title, message, channel from public.notifications where id = ${campaignId} limit 1`
  if (!campaign || !['PUSH', 'BOTH'].includes(campaign.channel)) return []
  const recipients = await sql`select student_id, subscription_id from public.notification_recipients
    where campaign_id = ${campaignId} and subscription_id is not null and push_status = 'PENDING'`
  return recipients.map((recipient: any) => ({
    studentId: String(recipient.student_id),
    subscriptionId: String(recipient.subscription_id),
    title: campaign.title,
    message: campaign.message,
  }))
}

async function sendPushAttemptStep(subscriptionId: string, title: string, message: string): Promise<PushResult> {
  'use step'
  return sendOneSignal(subscriptionId, title, message)
}

async function persistPushAttemptStep(campaignId: string, studentId: string, result: PushResult, attempts: number) {
  'use step'
  const sql = getSql()
  const shouldRetry = !result.ok && result.retryable === true && attempts < 3
  const status = result.ok ? 'QUEUED' : shouldRetry ? 'PENDING' : 'FAILED'
  await sql`update public.notification_recipients
    set push_status = ${status}, push_provider_id = ${result.providerId ?? null}, push_error = ${result.error ?? null}
    where campaign_id = ${campaignId} and student_id = ${studentId}`
  return shouldRetry
}

async function pollSmsStatusStep(deliveryId: string, providerId: string) {
  'use step'
  const sql = getSql()
  const [current] = await sql`select status, campaign_id, student_id from public.sms_deliveries where id = ${deliveryId} limit 1`
  if (!current || current.status === 'DELIVERED' || current.status === 'FAILED') return
  const providerStatus = await getSmsHubMessage(providerId)
  let status = current.status
  if (providerStatus.deliveryReport === 'delivered') status = 'DELIVERED'
  else if (providerStatus.deliveryReport === 'undelivered' || providerStatus.status === 'failed') status = 'FAILED'
  else if (providerStatus.status === 'sent') status = 'SENT'
  else if (providerStatus.status === 'queued') status = 'QUEUED'
  const statusPriority: Record<string, number> = { PENDING: 0, SENDING: 1, QUEUED: 2, SENT: 3, FAILED: 4, DELIVERED: 5 }
  if ((statusPriority[status] ?? 0) < (statusPriority[String(current.status)] ?? 0)) status = String(current.status)
  await sql`update public.sms_deliveries set
      status = ${status},
      delivered_at = case when ${status} = 'DELIVERED' then now() else delivered_at end,
      error_message = coalesce(${providerStatus.error ?? null}, error_message)
    where id = ${deliveryId} and status <> 'DELIVERED'`
  if (current.student_id) {
    await sql`update public.notification_recipients set sms_status = ${status}
      where campaign_id = ${current.campaign_id} and student_id = ${current.student_id}`
  }
}

async function loadQueuedStatusJobsStep(campaignId: string) {
  'use step'
  const sql = getSql()
  const queued = await sql`select id, provider_message_id from public.sms_deliveries
    where campaign_id = ${campaignId} and status = 'QUEUED' and provider_message_id is not null`
  return queued.map((delivery: any) => ({ id: String(delivery.id), providerId: String(delivery.provider_message_id) }))
}

async function refreshCampaignStep(campaignId: string) {
  'use step'
  return refreshCampaignStatus(campaignId)
}

export async function deliverBroadcastWorkflow(campaignId: string) {
  'use workflow'
  const campaign = await loadCampaignStep(campaignId)
  if (!campaign) return { campaignId, status: 'FAILED' }

  const smsJobs = await loadPendingSmsStep(campaignId)
  for (let index = 0; index < smsJobs.length; index += 1) {
    const job = smsJobs[index]
    let complete = false
    for (let attempt = 0; attempt < 4 && !complete; attempt += 1) {
      const claimed = await claimSmsAttemptStep(job.id)
      if (!claimed) {
        complete = true
        continue
      }
      const result = await sendSmsAttemptStep(claimed.phone, claimed.text)
      const persisted = await persistSmsAttemptStep(job.id, result, claimed.attempts)
      if (persisted.retry) await sleep(`${Math.max(1, persisted.delaySeconds || 1)}s`)
      else complete = true
    }
    if (index < smsJobs.length - 1) await sleep('1s')
  }

  const pushJobs = await loadPushJobsStep(campaignId)
  for (let index = 0; index < pushJobs.length; index += 10) {
    await Promise.all(pushJobs.slice(index, index + 10).map(async (job) => {
      let complete = false
      for (let attempt = 1; attempt <= 3 && !complete; attempt += 1) {
        const result = await sendPushAttemptStep(job.subscriptionId, job.title, job.message)
        const shouldRetry = await persistPushAttemptStep(campaignId, job.studentId, result, attempt)
        if (shouldRetry) await sleep(`${2 ** attempt}s`)
        else complete = true
      }
    }))
  }

  const statusJobs = await loadQueuedStatusJobsStep(campaignId)
  if (statusJobs.length) {
    await sleep('5s')
    for (let index = 0; index < statusJobs.length; index += 20) {
      await Promise.all(statusJobs.slice(index, index + 20).map((job) => pollSmsStatusStep(job.id, job.providerId)))
    }
  }

  const summary = await refreshCampaignStep(campaignId)
  return { campaignId, ...summary }
}
