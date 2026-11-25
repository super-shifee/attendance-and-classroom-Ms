import { Notification, SmsDelivery } from '@/lib/models'

const SMS_SUCCESS = new Set(['QUEUED', 'SENT', 'DELIVERED', 'ACCEPTED'])
const SMS_FINISHED = new Set(['SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'TEST_PASSED', 'ACCEPTED'])
const PUSH_SUCCESS = new Set(['QUEUED', 'SENT'])
const PUSH_FINISHED = new Set(['QUEUED', 'SENT', 'FAILED', 'NO_SUBSCRIPTION'])

export async function refreshCampaignStatus(campaignId: string) {
  const campaign = await Notification.findById(campaignId).select('channel recipients').lean()
  if (!campaign) return null

  const smsDeliveries = await SmsDelivery.find({ campaignId }).select('status').lean()
  const smsStatuses: string[] = smsDeliveries.map((delivery: any) => String(delivery.status))
  const pushStatuses: string[] = (campaign.recipients ?? []).map((recipient: any) => String(recipient.pushStatus || ''))
  const smsRequested = campaign.channel === 'SMS' || campaign.channel === 'BOTH'
  const pushRequested = campaign.channel === 'PUSH' || campaign.channel === 'BOTH'
  const smsSuccessful = smsStatuses.filter((status) => SMS_SUCCESS.has(status)).length
  const smsQueued = smsStatuses.filter((status) => status === 'QUEUED').length
  const smsSent = smsStatuses.filter((status) => status === 'SENT').length
  const smsDelivered = smsStatuses.filter((status) => status === 'DELIVERED').length
  const smsFailed = smsStatuses.filter((status) => status === 'FAILED').length
  const smsTested = smsStatuses.filter((status) => status === 'TEST_PASSED').length
  const pushQueued = pushStatuses.filter((status) => status === 'QUEUED').length
  const pushFailed = pushStatuses.filter((status) => status === 'FAILED').length
  const pushSkipped = pushStatuses.filter((status) => status === 'NO_SUBSCRIPTION').length
  const smsPending = smsStatuses.some((status) => status === 'PENDING' || status === 'SENDING')
  const pushPending = pushStatuses.some((status) => status === 'PENDING')
  const smsTerminal = smsStatuses.every((status) => SMS_FINISHED.has(status))
  const pushTerminal = pushStatuses.every((status) => PUSH_FINISHED.has(status))
  const allComplete = (!smsRequested || smsTerminal) && (!pushRequested || pushTerminal)
  const anyAccepted = smsStatuses.some((status) => SMS_SUCCESS.has(status)) || pushStatuses.some((status) => PUSH_SUCCESS.has(status))
  const anyFailure = smsFailed > 0 || pushFailed > 0 || pushSkipped > 0
  const allSmsDelivered = smsRequested && smsStatuses.length > 0 && smsStatuses.every((status) => status === 'DELIVERED' || status === 'SKIPPED')
  const allTestPassed = smsRequested && smsStatuses.length > 0 && smsStatuses.every((status) => status === 'TEST_PASSED' || status === 'SKIPPED')

  let status = 'QUEUED'
  if (smsPending || pushPending) status = 'SENDING'
  else if (!allComplete) status = 'QUEUED'
  else if (anyFailure) status = anyAccepted ? 'PARTIAL' : 'FAILED'
  else if (allTestPassed) status = 'TEST_PASSED'
  else if (allSmsDelivered && !pushRequested) status = 'DELIVERED'
  else status = 'SENT'

  const successfulMessages = (campaign.recipients ?? []).filter((recipient: any) => SMS_SUCCESS.has(String(recipient.smsStatus || '')) || PUSH_SUCCESS.has(String(recipient.pushStatus || ''))).length
  const failedMessages = (campaign.recipients ?? []).filter((recipient: any) => {
    const smsFailed = !smsRequested || ['FAILED', 'SKIPPED'].includes(String(recipient.smsStatus || ''))
    const pushFailed = !pushRequested || ['FAILED', 'NO_SUBSCRIPTION'].includes(String(recipient.pushStatus || ''))
    return smsFailed && pushFailed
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
      pushSuccessfulMessages: pushQueued,
      pushQueuedMessages: pushQueued,
      pushFailedMessages: pushFailed,
      pushSkippedMessages: pushSkipped,
    },
  })

  return { status, successfulMessages, failedMessages, smsSuccessful, smsQueued, smsSent, smsDelivered, smsFailed, smsTested, pushQueued, pushFailed, pushSkipped }
}
