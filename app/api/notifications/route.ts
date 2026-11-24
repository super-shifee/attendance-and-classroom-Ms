import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, Course, InAppNotification, Notification, SmsDelivery, Student, StudentPushSubscription } from '@/lib/models'
import { normalizeEthiopianPhone, sendSms, smsConfigured, smsConfigurationMessage } from '@/lib/sms'

const ONESIGNAL_APP_ID = () => process.env.ONESIGNAL_APP_ID?.trim()
const MAX_RECIPIENTS = 200
const studentProjection = '_id fullName ugr phoneNumber phone department'
const cleanText = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
const boundedText = (maximum: number, required = false) => z.string().max(maximum).transform(cleanText).pipe(required ? z.string().min(1).max(maximum) : z.string().max(maximum))
const requestSchema = z.object({
  title: boundedText(160, true),
  message: boundedText(1000, true),
  channel: z.enum(['SMS', 'PUSH']),
  studentIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(MAX_RECIPIENTS),
  className: boundedText(120).optional().default(''),
  roomNumber: boundedText(80).optional().default(''),
  classStartTime: boundedText(80).optional().default(''),
})

type Delivery = { student: any; ok: boolean; deliveryStatus: 'ACCEPTED' | 'FAILED' | 'SKIPPED' | 'NO_SUBSCRIPTION'; providerId?: string; error?: string }

const maskPhone = (value: unknown) => {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits ? `••••${digits.slice(-4)}` : 'Not provided'
}

function deliveryMessage(input: z.infer<typeof requestSchema>) {
  const details = [
    input.className && `Class: ${input.className}`,
    input.roomNumber && `Room: ${input.roomNumber}`,
    input.classStartTime && `Time: ${input.classStartTime}`,
  ].filter(Boolean)
  return `${input.title}: ${input.message}${details.length ? ` | ${details.join(' | ')}` : ''}`
}

async function withConcurrency<T, R>(items: T[], concurrency: number, task: (item: T) => Promise<R>) {
  const results = new Array<R>(items.length)
  let next = 0
  await Promise.all(Array.from({ length: Math.min(concurrency, items.length) }, async () => {
    while (next < items.length) {
      const index = next++
      results[index] = await task(items[index])
    }
  }))
  return results
}

async function sendPush(subscriptionId: string, title: string, message: string) {
  const response = await fetch('https://api.onesignal.com/notifications', {
    method: 'POST',
    headers: { Authorization: `Key ${process.env.ONESIGNAL_REST_API_KEY}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({
      app_id: ONESIGNAL_APP_ID(),
      include_subscription_ids: [subscriptionId],
      headings: { en: title },
      contents: { en: message },
    }),
    cache: 'no-store',
  })
  const data = await response.json().catch(() => ({}))
  if (!response.ok || !data.id || data.errors) {
    const providerMessage = Array.isArray(data.errors) ? data.errors.join('; ') : typeof data.errors === 'string' ? data.errors : data.errors ? JSON.stringify(data.errors) : data.message
    return { ok: false, error: String(providerMessage || `OneSignal returned ${response.status}.`) }
  }
  return { ok: true, providerId: String(data.id) }
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const studentId = params.get('studentId')
    await connectDb()
    const campaignId = params.get('campaignId')
    if (campaignId) {
      const campaign = await Notification.findById(campaignId).select('_id').lean()
      if (!campaign) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 })
      const deliveries = await SmsDelivery.find({ campaignId }).sort({ createdAt: 1 }).lean()
      return NextResponse.json({ deliveries: deliveries.map((delivery: any) => ({ ...delivery, recipientPhone: maskPhone(delivery.recipientPhone) })), configured: smsConfigured() })
    }
    if (studentId) {
      const notifications = await InAppNotification.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean()
      return NextResponse.json({ notifications, configured: smsConfigured() })
    }

    const [notifications, courses, departments, students] = await Promise.all([
      Notification.find().sort({ createdAt: -1 }).limit(100).lean(),
      Course.find({ code: { $not: /^(CS)?301$/i }, name: { $not: /^data structures?$/i } }).select('_id code name').sort({ name: 1 }).lean(),
      Student.distinct('department'),
      Student.find().select(studentProjection).sort({ fullName: 1 }).lean(),
    ])
    const subscriptions = await StudentPushSubscription.find({ studentId: { $in: students.map((student: any) => student._id) } }).select('studentId subscriptionId').lean()
    const subscriptionsByStudent = new Map(subscriptions.map((item: any) => [String(item.studentId), item.subscriptionId]))
    const safeHistory = notifications.map((campaign: any) => ({
      ...campaign,
      channel: campaign.channel ?? 'SMS',
      recipients: (campaign.recipients ?? []).map((recipient: any) => ({ ...recipient, phone: maskPhone(recipient.phone) })),
    }))

    return NextResponse.json({
      notifications: safeHistory,
      configured: smsConfigured(),
      pushConfigured: Boolean(process.env.ONESIGNAL_REST_API_KEY && ONESIGNAL_APP_ID()),
      pushConfigurationMessage: 'Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only Vercel environment variables.',
      courses,
      departments: departments.filter(Boolean),
      students: students.map((student: any) => ({
        _id: String(student._id), fullName: student.fullName, ugr: student.ugr,
        department: student.department, phoneNumber: student.phoneNumber || student.phone || '',
        pushSubscriptionId: subscriptionsByStudent.get(String(student._id)) ?? '',
      })),
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load notification data.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const input = requestSchema.parse(await request.json())
    if (new Set(input.studentIds).size !== input.studentIds.length) return NextResponse.json({ error: 'The selected recipient list contains duplicates.' }, { status: 400 })
    if (input.channel === 'SMS' && !smsConfigured()) return NextResponse.json({ error: `SMS gateway is not configured. ${smsConfigurationMessage}` }, { status: 503 })
    if (input.channel === 'PUSH' && (!process.env.ONESIGNAL_REST_API_KEY || !ONESIGNAL_APP_ID())) return NextResponse.json({ error: 'OneSignal push is not configured. Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only Vercel environment variables.' }, { status: 503 })

    await connectDb()
    const operatorIp = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown-operator'
    const operatorKey = `testing-operator:${operatorIp}`
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000)
    const lastMinute = new Date(Date.now() - 60 * 1000)
    const recentCampaigns = await Notification.countDocuments({ initiatedBy: operatorKey, createdAt: { $gte: hourAgo } })
    const lastCampaign = await Notification.findOne({ initiatedBy: operatorKey, createdAt: { $gte: lastMinute } }).select('_id').lean()
    if (lastCampaign || recentCampaigns >= 3) return NextResponse.json({ error: 'Rate limit reached. Wait at least one minute between campaigns and send no more than three campaigns per hour.' }, { status: 429 })

    const selectedStudents = await Student.find({ _id: { $in: input.studentIds } }).select(studentProjection).lean()
    if (selectedStudents.length !== input.studentIds.length) return NextResponse.json({ error: 'One or more selected students were not found in the registered-student database.' }, { status: 404 })
    const studentsById = new Map(selectedStudents.map((student: any) => [String(student._id), student]))
    const students = input.studentIds.map((id) => studentsById.get(id)!)
    if (process.env.BROADCAST_TEST_ONLY?.trim().toLowerCase() === 'true') {
      const configuredTestPhone = normalizeEthiopianPhone(process.env.TEST_PHONE_NUMBER)
      if (!configuredTestPhone) return NextResponse.json({ error: 'Test-only broadcast mode requires a valid TEST_PHONE_NUMBER server environment variable.' }, { status: 503 })
      if (input.channel !== 'SMS' || students.length !== 1) return NextResponse.json({ error: 'Test-only mode allows one SMS recipient per request.' }, { status: 403 })
      const recipientPhone = normalizeEthiopianPhone(students[0].phoneNumber || students[0].phone)
      if (!recipientPhone || recipientPhone !== configuredTestPhone) return NextResponse.json({ error: 'Test-only mode only allows sending to the configured test phone number.' }, { status: 403 })
    }
    const composedMessage = deliveryMessage(input)
    if (input.channel === 'SMS' && Array.from(composedMessage).length > 480) return NextResponse.json({ error: 'The composed SMS must be 480 characters or fewer, including the title and optional class details.' }, { status: 400 })
    const smsBody = composedMessage
    let deliveries: Delivery[]

    if (input.channel === 'SMS') {
      const seenPhones = new Set<string>()
      const prepared = students.map((student: any) => {
        const phone = normalizeEthiopianPhone(student.phoneNumber || student.phone)
        if (!phone) return { student, phone: null, error: 'No valid Ethiopian phone number is registered.' }
        if (seenPhones.has(phone)) return { student, phone, error: 'This phone number is shared with another selected student; duplicate SMS suppressed.' }
        seenPhones.add(phone)
        return { student, phone, error: null }
      })
      const sendable = prepared.filter((item) => item.phone && !item.error)
      const results = await withConcurrency(sendable, 5, async ({ phone }) => sendSms(phone!, smsBody))
      let resultIndex = 0
      deliveries = prepared.map((item): Delivery => {
        if (item.error) return { student: item.student, ok: false, deliveryStatus: item.phone ? 'SKIPPED' : 'FAILED', error: item.error }
        const result = results[resultIndex++]
        return { student: item.student, ok: result.ok, deliveryStatus: result.ok ? 'ACCEPTED' : 'FAILED', providerId: result.providerId, error: result.error }
      })
    } else {
      const mappings = await StudentPushSubscription.find({ studentId: { $in: students.map((student: any) => student._id) } }).select('studentId subscriptionId').lean()
      const mappingByStudent = new Map(mappings.map((mapping: any) => [String(mapping.studentId), mapping.subscriptionId]))
      const pushTargets = students.map((student: any) => ({ student, subscriptionId: mappingByStudent.get(String(student._id)) }))
      const subscribed = pushTargets.filter((target) => target.subscriptionId)
      const results = await withConcurrency(subscribed, 5, async ({ subscriptionId }) => {
        try { return await sendPush(subscriptionId!, input.title, composedMessage) }
        catch (cause) { return { ok: false, error: cause instanceof Error ? cause.message : 'OneSignal request failed.' } }
      })
      let resultIndex = 0
      deliveries = pushTargets.map((target): Delivery => {
        if (!target.subscriptionId) return { student: target.student, ok: false, deliveryStatus: 'NO_SUBSCRIPTION', error: 'No OneSignal subscription is linked to this student.' }
        const result = results[resultIndex++]
        return { student: target.student, ok: result.ok, deliveryStatus: result.ok ? 'ACCEPTED' : 'FAILED', providerId: result.providerId, error: result.error }
      })
    }

    const successful = deliveries.filter((delivery) => delivery.ok).length
    const failed = deliveries.filter((delivery) => delivery.deliveryStatus === 'FAILED').length
    const skipped = deliveries.filter((delivery) => delivery.deliveryStatus === 'SKIPPED' || delivery.deliveryStatus === 'NO_SUBSCRIPTION').length
    const status = successful === deliveries.length ? 'SUBMITTED' : successful ? 'PARTIAL' : 'FAILED'
    const campaign = await Notification.create({
      title: input.title,
      message: composedMessage,
      channel: input.channel,
      className: input.className || undefined,
      roomNumber: input.roomNumber || undefined,
      classStartTime: input.classStartTime || undefined,
      recipientType: 'selected',
      totalRecipients: students.length,
      excludedRecipients: deliveries.filter((delivery) => delivery.deliveryStatus === 'SKIPPED' || delivery.deliveryStatus === 'NO_SUBSCRIPTION').length,
      successfulMessages: successful,
      failedMessages: failed,
      status,
      initiatedBy: operatorKey,
      recipients: deliveries.map(({ student, ok, deliveryStatus, providerId, error }) => ({
        studentId: student._id,
        fullName: student.fullName,
        ugr: student.ugr,
        phone: student.phoneNumber || student.phone || '',
        ok,
        deliveryStatus,
        providerId,
        error,
      })),
    })

    if (input.channel === 'SMS') {
      await SmsDelivery.insertMany(deliveries.map(({ student, deliveryStatus, providerId, error }) => ({
        campaignId: campaign._id,
        studentId: student._id,
        recipientPhone: normalizeEthiopianPhone(student.phoneNumber || student.phone) ?? '',
        message: smsBody,
        providerMessageId: providerId,
        status: deliveryStatus === 'ACCEPTED' ? 'ACCEPTED' : deliveryStatus === 'SKIPPED' ? 'SKIPPED' : 'FAILED',
        errorMessage: error,
        sentAt: new Date(),
      })))
    }

    await InAppNotification.insertMany(students.map((student: any) => ({
      campaignId: campaign._id,
      studentId: student._id,
      title: input.title,
      message: composedMessage,
      lecturerName: 'Attendly Dashboard Operator',
    })))
    return NextResponse.json({
      notification: { ...campaign.toObject(), recipients: campaign.recipients.map((recipient: any) => ({ ...recipient.toObject(), phone: maskPhone(recipient.phone) })) },
      channel: input.channel,
      total: students.length,
      summary: `${successful} sent, ${failed} failed`,
      accepted: successful,
      failed,
      skipped,
      results: deliveries.map(({ student, deliveryStatus, ok, error }) => ({ studentName: student.fullName, ugr: student.ugr, deliveryStatus, acceptedByProvider: ok, error })),
    }, { status: 201 })
  } catch (error) {
    const isInputError = error instanceof z.ZodError || error instanceof SyntaxError
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Notification could not be sent.'
    return NextResponse.json({ error: message }, { status: isInputError ? 400 : 500 })
  }
}
