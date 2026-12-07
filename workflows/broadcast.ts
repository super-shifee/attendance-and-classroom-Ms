import { sleep } from 'workflow'
import { connectDb, Notification, SmsDelivery, StudentPushSubscription } from '@/lib/models'
import { refreshCampaignStatus } from '@/lib/notification-status'
import { fetchOneSignalDelivery, sendOneSignalToStudent, type PushResult } from '@/lib/onesignal'
import { getSmsHubMessage, sendSms, type SmsResult } from '@/lib/sms'

type SmsAttempt = { ok: boolean; providerId?: string; providerStatus?: string; network?: string; creditsUsed?: number; requestId?: string; error?: string; retryable?: boolean; retryAfterSeconds?: number; testMode?: boolean }
type SmsJob = { id: string; phone: string; text: string }
type PushJob = { studentId: string; externalId: string; title: string; message: string }
type PushDeliveryJob = { studentId: string; providerId: string }

async function loadCampaignStep(campaignId: string) {
  'use step'
  await connectDb()
  const campaign = await Notification.findById(campaignId).select('channel title message recipients').lean()
  if (!campaign) return null
  return { channel: campaign.channel, title: campaign.title, message: campaign.message }
}

async function loadPendingSmsStep(campaignId: string): Promise<SmsJob[]> {
  'use step'
  await connectDb()
  const pending = await SmsDelivery.find({ campaignId, status: 'PENDING' }).select('_id recipientPhone message').sort({ createdAt: 1 }).lean()
  return pending.map((delivery: any) => ({ id: String(delivery._id), phone: delivery.recipientPhone, text: delivery.message }))
}

async function claimSmsAttemptStep(deliveryId: string) {
  'use step'
  await connectDb()
  const delivery = await SmsDelivery.findOneAndUpdate(
    { _id: deliveryId, status: 'PENDING' },
    { $set: { status: 'SENDING', lastAttemptAt: new Date(), nextAttemptAt: null }, $inc: { attempts: 1 } },
    { new: true },
  ).select('recipientPhone message attempts').lean()
  return delivery ? { phone: delivery.recipientPhone, text: delivery.message, attempts: delivery.attempts } : null
}

async function sendSmsAttemptStep(phone: string, text: string): Promise<SmsAttempt> {
  'use step'
  return sendSms(phone, text)
}

async function persistSmsAttemptStep(deliveryId: string, result: SmsAttempt, attempts: number) {
  'use step'
  await connectDb()
  const delivery = await SmsDelivery.findById(deliveryId).select('campaignId studentId').lean()
  if (!delivery) return { retry: false }
  const maxAttempts = 4
  const shouldRetry = !result.ok && result.retryable === true && attempts < maxAttempts
  let status: string
  let nextAttemptAt: Date | undefined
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
  await SmsDelivery.updateOne({ _id: deliveryId }, {
    $set: {
      status,
      providerMessageId: result.providerId || '',
      providerRequestId: result.requestId || '',
      providerNetwork: result.network || '',
      creditsUsed: result.creditsUsed ?? 0,
      errorMessage: result.error ? `${result.error}${result.requestId ? ` (request ${result.requestId})` : ''}` : '',
      nextAttemptAt,
      ...(status === 'QUEUED' || status === 'TEST_PASSED' ? { sentAt: new Date() } : {}),
    },
  })
  await Notification.updateOne({ _id: delivery.campaignId, 'recipients.studentId': delivery.studentId }, {
    $set: {
      'recipients.$.smsStatus': status,
      'recipients.$.smsProviderMessageId': result.providerId,
      'recipients.$.smsError': result.error,
    },
  })
  return { retry: shouldRetry, delaySeconds, providerId: result.providerId, testMode: result.testMode }
}

async function loadPushJobsStep(campaignId: string): Promise<PushJob[]> {
  'use step'
  await connectDb()
  const campaign = await Notification.findById(campaignId).select('title message channel recipients').lean()
  if (!campaign || !['PUSH', 'BOTH'].includes(campaign.channel)) return []
  return (campaign.recipients ?? [])
    .filter((recipient: any) => recipient.externalId && recipient.pushStatus === 'PENDING')
    .map((recipient: any) => ({
      studentId: String(recipient.studentId),
      externalId: String(recipient.externalId),
      title: campaign.title,
      message: campaign.message,
    }))
}

async function sendPushAttemptStep(externalId: string, title: string, message: string): Promise<PushResult> {
  'use step'
  return sendOneSignalToStudent(externalId, title, message)
}

async function persistPushAttemptStep(campaignId: string, studentId: string, result: PushResult, attempt: number) {
  'use step'
  await connectDb()
  const shouldRetry = result.status === 'FAILED' && result.retryable === true && attempt < 3
  const pushStatus = result.status === 'ACCEPTED' ? 'QUEUED' : result.status === 'NO_SUBSCRIPTION' ? 'NO_SUBSCRIPTION' : shouldRetry ? 'PENDING' : 'FAILED'
  await Notification.updateOne({ _id: campaignId, 'recipients.studentId': studentId }, {
    $set: {
      'recipients.$.pushStatus': pushStatus,
      'recipients.$.pushProviderId': result.providerId,
      'recipients.$.pushError': result.error ?? '',
    },
  })
  if (result.status === 'NO_SUBSCRIPTION') {
    await StudentPushSubscription.updateOne({ studentId }, { $set: { active: false } })
  }
  return shouldRetry
}

async function loadPushDeliveryJobsStep(campaignId: string): Promise<PushDeliveryJob[]> {
  'use step'
  await connectDb()
  const campaign = await Notification.findById(campaignId).select('recipients').lean()
  return (campaign?.recipients ?? [])
    .filter((recipient: any) => recipient.pushStatus === 'QUEUED' && recipient.pushProviderId)
    .map((recipient: any) => ({ studentId: String(recipient.studentId), providerId: String(recipient.pushProviderId) }))
}

async function pollPushDeliveryStep(campaignId: string, studentId: string, providerId: string): Promise<boolean> {
  'use step'
  await connectDb()
  const lookup = await fetchOneSignalDelivery(providerId)
  if (!lookup.ok) return false
  const { successful, failed, errored, received, remaining } = lookup.report
  if (remaining !== 0) return false

  let pushStatus: 'DELIVERED' | 'SENT' | 'FAILED'
  let pushError = ''
  if (received > 0) {
    pushStatus = 'DELIVERED'
  } else if (successful > 0) {
    pushStatus = 'SENT'
  } else {
    pushStatus = 'FAILED'
    pushError = failed > 0 || errored > 0
      ? 'OneSignal could not deliver to this browser; its push subscription is no longer valid.'
      : 'OneSignal reported no active browser subscription at delivery time.'
  }
  if (failed > 0) {
    await StudentPushSubscription.updateOne({ studentId }, { $set: { active: false } })
  }
  await Notification.updateOne({ _id: campaignId, 'recipients.studentId': studentId }, {
    $set: { 'recipients.$.pushStatus': pushStatus, 'recipients.$.pushError': pushError },
  })
  return true
}

async function loadQueuedStatusJobsStep(campaignId: string) {
  'use step'
  await connectDb()
  const queued = await SmsDelivery.find({ campaignId, status: 'QUEUED', providerMessageId: { $exists: true } }).select('_id providerMessageId').lean()
  return queued.map((delivery: any) => ({ id: String(delivery._id), providerId: String(delivery.providerMessageId) }))
}

async function pollSmsStatusStep(deliveryId: string, providerId: string) {
  'use step'
  await connectDb()
  const current = await SmsDelivery.findById(deliveryId).select('status campaignId studentId').lean()
  if (!current || current.status === 'DELIVERED' || current.status === 'FAILED') return
  const providerStatus = await getSmsHubMessage(providerId)
  let status = current.status
  if (providerStatus.deliveryReport === 'delivered') status = 'DELIVERED'
  else if (providerStatus.deliveryReport === 'undelivered' || providerStatus.status === 'failed') status = 'FAILED'
  else if (providerStatus.status === 'sent') status = 'SENT'
  else if (providerStatus.status === 'queued') status = 'QUEUED'
  const statusPriority: Record<string, number> = { PENDING: 0, SENDING: 1, QUEUED: 2, SENT: 3, FAILED: 4, DELIVERED: 5 }
  if ((statusPriority[status] ?? 0) < (statusPriority[String(current.status)] ?? 0)) status = String(current.status)
  await SmsDelivery.updateOne({ _id: deliveryId, status: { $ne: 'DELIVERED' } }, {
    $set: { status, ...(status === 'DELIVERED' ? { deliveredAt: new Date() } : {}), ...(providerStatus.error ? { errorMessage: providerStatus.error } : {}) },
  })
  await Notification.updateOne({ _id: current.campaignId, 'recipients.studentId': current.studentId }, { $set: { 'recipients.$.smsStatus': status } })
}

async function refreshCampaignStep(campaignId: string) {
  'use step'
  await connectDb()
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
        const result = await sendPushAttemptStep(job.externalId, job.title, job.message)
        const shouldRetry = await persistPushAttemptStep(campaignId, job.studentId, result, attempt)
        if (shouldRetry) await sleep(`${2 ** attempt}s`)
        else complete = true
      }
    }))
  }

  let pendingDeliveries = await loadPushDeliveryJobsStep(campaignId)
  for (let round = 0; round < 3 && pendingDeliveries.length > 0; round += 1) {
    await sleep('20s')
    const settled: boolean[] = []
    for (let index = 0; index < pendingDeliveries.length; index += 20) {
      const batch = pendingDeliveries.slice(index, index + 20)
      settled.push(...await Promise.all(batch.map((job) => pollPushDeliveryStep(campaignId, job.studentId, job.providerId))))
    }
    pendingDeliveries = pendingDeliveries.filter((_, index) => !settled[index])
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
