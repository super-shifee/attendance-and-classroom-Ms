import { Notification, SmsDelivery } from '@/lib/models'

const SMS_SUCCESS = new Set(['QUEUED', 'SENT', 'DELIVERED', 'ACCEPTED'])
const SMS_FINISHED = new Set(['SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'TEST_PASSED', 'ACCEPTED'])
const PUSH_ACCEPTED = new Set(['QUEUED', 'SENT', 'DELIVERED'])
const PUSH_FINISHED = new Set(['QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'NO_SUBSCRIPTION'])

export async function refreshCampaignStatus(campaignId: string) {
  const campaign = await Notification.findById(campaignId).select('channel recipients').lean()
  if (!campaign) return null

  const smsDeliveries = await SmsDelivery.find({ campaignId }).select('status').lean()
  const smsStatuses: string[] = smsDeliveries.map((delivery: any) => String(delivery.status))
  const pushStatuses: string[] = (campaign.recipients ?? []).map((recipient: any) => String(recipient.pushStatus || ''))
  const smsRequested = campaign.channel === 'SMS' || campaign.channel === 'BOTH'
  const pushRequested = campaign.channel === 'PUSH' || campaign.channel === 'BOTH'
  const countSms = (status: string) => smsStatuses.filter((item) => item === status).length
  const countPush = (status: string) => pushStatuses.filter((item) => item === status).length
  const smsSuccessful = smsStatuses.filter((status) => SMS_SUCCESS.has(status)).length
  const smsQueued = countSms('QUEUED')
  const smsSent = countSms('SENT')
  const smsDelivered = countSms('DELIVERED')
  const smsFailed = countSms('FAILED')
  const smsTested = countSms('TEST_PASSED')
  const pushAccepted = pushStatuses.filter((status) => PUSH_ACCEPTED.has(status)).length
  const pushQueued = countPush('QUEUED')
  const pushSent = countPush('SENT')
  const pushDelivered = countPush('DELIVERED')
  const pushFailed = countPush('FAILED')
  const pushSkipped = countPush('NO_SUBSCRIPTION')
  const smsPending = smsStatuses.some((status) => status === 'PENDING' || status === 'SENDING')
  const pushPending = pushStatuses.some((status) => status === 'PENDING')
  const smsTerminal = smsStatuses.every((status) => SMS_FINISHED.has(status))
  const pushTerminal = pushStatuses.every((status) => PUSH_FINISHED.has(status))
  const allComplete = (!smsRequested || smsTerminal) && (!pushRequested || pushTerminal)
  const anyAccepted = smsStatuses.some((status) => SMS_SUCCESS.has(status)) || pushAccepted > 0
  const anyFailure = smsFailed > 0 || pushFailed > 0 || pushSkipped > 0
  const allSmsDelivered = smsRequested && smsStatuses.length > 0 && smsStatuses.every((status) => status === 'DELIVERED' || status === 'SKIPPED')
  const allTestPassed = smsRequested && smsStatuses.length > 0 && smsStatuses.every((status) => status === 'TEST_PASSED' || status === 'SKIPPED')

  let status = 'QUEUED'
  if (smsPending || pushPending) status = 'SENDING'
  else if (!allComplete) status = 'QUEUED'
  else if (anyFailure) status = anyAccepted ? 'PARTIAL' : 'FAILED'
  else if (allTestPassed) status = 'TEST_PASSED'
  else if (pushQueued > 0) status = 'QUEUED'
  else if (allSmsDelivered && !pushRequested) status = 'DELIVERED'
  else status = 'SENT'

  const successfulMessages = (campaign.recipients ?? []).filter((recipient: any) => SMS_SUCCESS.has(String(recipient.smsStatus || '')) || PUSH_ACCEPTED.has(String(recipient.pushStatus || ''))).length
  const failedMessages = (campaign.recipients ?? []).filter((recipient: any) => {
    const smsFailedForRecipient = !smsRequested || ['FAILED', 'SKIPPED'].includes(String(recipient.smsStatus || ''))
    const pushFailedForRecipient = !pushRequested || ['FAILED', 'NO_SUBSCRIPTION'].includes(String(recipient.pushStatus || ''))
    return smsFailedForRecipient && pushFailedForRecipient
  }).length

  await Notification.updateOne({ _id: campaignId }, {
    $set: {
      status,
      successfulMessages,
      failedMessages,
      smsSuccessfulMessages: smsSuccessful,
      smsQueuedMessages: smsQueued,
      smsSentMessages: smsSent,
      smsDeliveredMessages: smsDelivered,
      smsFailedMessages: smsFailed,
      smsTestMessages: smsTested,
      pushSuccessfulMessages: pushAccepted,
      pushQueuedMessages: pushQueued,
      pushSentMessages: pushSent,
      pushDeliveredMessages: pushDelivered,
      pushFailedMessages: pushFailed,
      pushSkippedMessages: pushSkipped,
    },
  })

  return { status, successfulMessages, failedMessages, smsSuccessful, smsQueued, smsSent, smsDelivered, smsFailed, smsTested, pushAccepted, pushQueued, pushSent, pushDelivered, pushFailed, pushSkipped }
}
