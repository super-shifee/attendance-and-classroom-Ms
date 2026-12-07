import { NextResponse } from 'next/server'
import { start } from 'workflow/api'
import { z } from 'zod'
import { normalizeUgr } from '@/lib/attendance-api'
import { requireLecturer } from '@/lib/lecturer-auth'
import { connectDb, Course, InAppNotification, Notification, SmsDelivery, Student, StudentPushSubscription } from '@/lib/models'
import { pushConfigured, pushConfigurationMessage } from '@/lib/onesignal'
import { normalizeEthiopianPhone, smsConfigured, smsConfigurationMessage, smsTestMode } from '@/lib/sms'
import { deliverBroadcastWorkflow } from '@/workflows/broadcast'

const MAX_RECIPIENTS = 200
const studentProjection = '_id fullName ugr phoneNumber phone department registeredCourseIds registeredCourses'
const PUSH_ACCEPTED_STATUSES = ['QUEUED', 'SENT', 'DELIVERED']
const cleanText = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()
const boundedText = (maximum: number, required = false) => z.string().max(maximum).transform(cleanText).pipe(required ? z.string().min(1).max(maximum) : z.string().max(maximum))
const requestSchema = z.object({
  title: boundedText(160, true),
  message: boundedText(1000, true),
  courseId: z.string().regex(/^[a-f\d]{24}$/i),
  channel: z.enum(['SMS', 'PUSH', 'BOTH']),
  studentIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(MAX_RECIPIENTS),
  requestId: z.string().uuid(),
  className: boundedText(120).optional().default(''),
  roomNumber: boundedText(80).optional().default(''),
  classStartTime: boundedText(80).optional().default(''),
})

const maskPhone = (value: unknown) => {
  const digits = String(value ?? '').replace(/\D/g, '')
  return digits ? `••••${digits.slice(-4)}` : 'Not provided'
}

function safeCampaignRecipient(recipient: any) {
  return { ...recipient, phone: maskPhone(recipient.phone) }
}

function notificationDetails(input: z.infer<typeof requestSchema>) {
  return [
    input.className && `Class: ${input.className}`,
    input.roomNumber && `Room: ${input.roomNumber}`,
    input.classStartTime && `Time: ${input.classStartTime}`,
  ].filter(Boolean).join(' | ')
}

function smsMessage(input: z.infer<typeof requestSchema>) {
  const details = notificationDetails(input)
  return `${input.title}: ${input.message}${details ? ` | ${details}` : ''}`
}

function pushMessage(input: z.infer<typeof requestSchema>) {
  const details = notificationDetails(input)
  return `${input.message}${details ? ` | ${details}` : ''}`
}

async function loadCourseStudents(course: any) {
  return Student.find({
    $or: [
      { _id: { $in: course.studentIds ?? [] } },
      { registeredCourseIds: course._id },
      { registeredCourses: course.name },
    ],
  }).select(studentProjection).sort({ fullName: 1 }).lean()
}

export async function GET(request: Request) {
  try {
    const params = new URL(request.url).searchParams
    const studentId = params.get('studentId')
    if (studentId) {
      await connectDb()
      const notifications = await InAppNotification.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean()
      return NextResponse.json({ notifications })
    }

    const auth = await requireLecturer(request)
    if (!auth.ok) return auth.response
    const lecturerId = auth.lecturer._id
    await connectDb()
    const campaignId = params.get('campaignId')
    const courseId = params.get('courseId')
    if (campaignId) {
      const campaign = await Notification.findOne({ _id: campaignId, lecturerId }).populate('courseId', 'code name').populate('lecturerId', 'fullName').lean()
      if (!campaign) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 })
      const deliveries = await SmsDelivery.find({ campaignId }).sort({ createdAt: 1 }).lean()
      const safeCampaign = { ...campaign, recipients: (campaign.recipients ?? []).map(safeCampaignRecipient) }
      const deliveriesByStudent = new Map(deliveries.map((delivery: any) => [String(delivery.studentId), delivery]))
      const results = (campaign.recipients ?? []).map((recipient: any) => {
        const delivery: any = deliveriesByStudent.get(String(recipient.studentId))
        return {
          studentName: recipient.fullName,
          ugr: recipient.ugr,
          smsStatus: delivery?.status || recipient.smsStatus,
          pushStatus: recipient.pushStatus,
          error: delivery?.errorMessage || recipient.smsError || recipient.pushError,
        }
      })
      return NextResponse.json({
        campaign: { ...safeCampaign, courseName: (campaign.courseId as any)?.name, lecturerName: (campaign.lecturerId as any)?.fullName },
        summary: `${campaign.smsSentMessages ?? 0} sent, ${campaign.smsFailedMessages ?? 0} failed, ${campaign.smsQueuedMessages ?? 0} queued`,
        results,
        deliveries: deliveries.map((delivery: any) => ({ ...delivery, recipientPhone: maskPhone(delivery.recipientPhone) })),
      })
    }
    if (courseId) {
      if (!/^[a-f\d]{24}$/i.test(courseId)) return NextResponse.json({ error: 'A valid courseId is required.' }, { status: 400 })
      const course = await Course.findOne({ _id: courseId, lecturerId }).populate('lecturerId', 'fullName').lean()
      if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      const students = await loadCourseStudents(course)
      const pushLinks = await StudentPushSubscription.find({ studentId: { $in: students.map((student: any) => student._id) }, active: true }).select('studentId').lean()
      const pushEnabledStudentIds = new Set(pushLinks.map((link: any) => String(link.studentId)))
      return NextResponse.json({
        course: { _id: String(course._id), code: course.code, name: course.name, lecturerName: (course.lecturerId as any)?.fullName || 'Course lecturer' },
        students: students.map((student: any) => ({
          _id: String(student._id),
          fullName: student.fullName,
          ugr: student.ugr,
          department: student.department,
          pushEnabled: pushEnabledStudentIds.has(String(student._id)),
        })),
      })
    }

    const [notifications, courses] = await Promise.all([
      Notification.find({ lecturerId }).sort({ createdAt: -1 }).limit(100).populate('courseId', 'code name').populate('lecturerId', 'fullName').lean(),
      Course.find({ lecturerId, code: { $not: /^(CS)?301$/i }, name: { $not: /^data structures?$/i } }).select('_id code name lecturerId').populate('lecturerId', 'fullName').sort({ name: 1 }).lean(),
    ])
    const safeHistory = notifications.map((campaign: any) => ({
      ...campaign,
      channel: campaign.channel ?? 'SMS',
      courseName: campaign.courseId?.name || 'Course unavailable',
      lecturerName: campaign.lecturerId?.fullName || 'Course lecturer',
      recipients: (campaign.recipients ?? []).map(safeCampaignRecipient),
    }))
    return NextResponse.json({
      notifications: safeHistory,
      configured: smsConfigured(),
      smsConfigurationMessage,
      smsTestMode: smsTestMode(),
      pushConfigured: pushConfigured(),
      pushConfigurationMessage,
      courses: courses.map((course: any) => ({
        _id: String(course._id),
        code: course.code,
        name: course.name,
        lecturerId: String(course.lecturerId?._id ?? course.lecturerId ?? ''),
        lecturerName: course.lecturerId?.fullName || 'Course lecturer',
      })),
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load notification data.' }, { status: 500 })
  }
}

async function initialCampaignResponse(campaignId: string, statusCode = 202) {
  const [campaign, deliveries] = await Promise.all([
    Notification.findById(campaignId).populate('courseId', 'code name').populate('lecturerId', 'fullName').lean(),
    SmsDelivery.find({ campaignId }).sort({ createdAt: 1 }).lean(),
  ])
  if (!campaign) return NextResponse.json({ error: 'Campaign was not found.' }, { status: 404 })
  const smsSent = deliveries.filter((delivery: any) => delivery.status === 'SENT' || delivery.status === 'DELIVERED').length
  const smsFailed = deliveries.filter((delivery: any) => delivery.status === 'FAILED').length
  const smsQueued = deliveries.filter((delivery: any) => delivery.status === 'PENDING' || delivery.status === 'SENDING' || delivery.status === 'QUEUED').length
  const smsSkipped = deliveries.filter((delivery: any) => delivery.status === 'SKIPPED').length
  const smsTested = deliveries.filter((delivery: any) => delivery.status === 'TEST_PASSED').length
  const pushStatuses: string[] = (campaign.recipients ?? []).map((recipient: any) => String(recipient.pushStatus || ''))
  const countPush = (...statuses: string[]) => pushStatuses.filter((status) => statuses.includes(status)).length
  const pushAccepted = countPush(...PUSH_ACCEPTED_STATUSES)
  const pushSent = countPush('SENT', 'DELIVERED')
  const pushDelivered = countPush('DELIVERED')
  const pushFailed = countPush('FAILED')
  const pushSkipped = countPush('NO_SUBSCRIPTION')
  const smsSummary = smsTested
    ? `SMS test mode: ${smsTested} passed validation; no SMS was sent or charged.`
    : `SMS: ${smsSent} sent, ${smsFailed} failed, ${smsQueued} queued${smsSkipped ? `, ${smsSkipped} skipped` : ''}`
  const pushSummary = `Push: ${pushAccepted} accepted by OneSignal, ${pushSent} sent to browser push, ${pushDelivered} delivered, ${pushFailed} failed, ${pushSkipped} without subscription`
  const summary = campaign.channel === 'PUSH' ? pushSummary : campaign.channel === 'BOTH' ? `${smsSummary} · ${pushSummary}` : smsSummary
  return NextResponse.json({
    campaign: { ...campaign, recipients: (campaign.recipients ?? []).map(safeCampaignRecipient), courseName: (campaign.courseId as any)?.name, lecturerName: (campaign.lecturerId as any)?.fullName },
    channel: campaign.channel,
    total: campaign.totalRecipients,
    summary,
    results: (campaign.recipients ?? []).map((recipient: any) => ({
      studentName: recipient.fullName,
      ugr: recipient.ugr,
      smsStatus: recipient.smsStatus,
      pushStatus: recipient.pushStatus,
      error: recipient.smsError || recipient.pushError,
    })),
    deliveries: deliveries.map((delivery: any) => ({ ...delivery, recipientPhone: maskPhone(delivery.recipientPhone) })),
  }, { status: statusCode })
}

export async function POST(request: Request) {
  let campaignId = ''
  let requestId = ''
  let lecturerId = ''
  try {
    const auth = await requireLecturer(request)
    if (!auth.ok) return auth.response
    lecturerId = String(auth.lecturer._id)

    const input = requestSchema.parse(await request.json())
    requestId = input.requestId
    const wantsSms = input.channel === 'SMS' || input.channel === 'BOTH'
    const wantsPush = input.channel === 'PUSH' || input.channel === 'BOTH'
    if (wantsSms && !smsConfigured()) return NextResponse.json({ error: smsConfigurationMessage }, { status: 503 })
    if (wantsPush && !pushConfigured()) return NextResponse.json({ error: pushConfigurationMessage }, { status: 503 })

    await connectDb()
    const duplicate = await Notification.findOne({ idempotencyKey: input.requestId, lecturerId }).select('_id').lean()
    if (duplicate) return initialCampaignResponse(String(duplicate._id), 200)

    const operatorIp = request.headers.get('x-real-ip') || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim() || 'unknown-operator'
    const operatorKey = `testing-operator:${operatorIp}`
    const hourAgo = new Date(Date.now() - 60 * 60 * 1000)
    const lastMinute = new Date(Date.now() - 60 * 1000)
    const recentCampaigns = await Notification.countDocuments({ initiatedBy: operatorKey, createdAt: { $gte: hourAgo } })
    const lastCampaign = await Notification.findOne({ initiatedBy: operatorKey, createdAt: { $gte: lastMinute } }).select('_id').lean()
    if (lastCampaign || recentCampaigns >= 3) return NextResponse.json({ error: 'Rate limit reached. Wait at least one minute between campaigns and send no more than three campaigns per hour.' }, { status: 429 })

    const course = await Course.findById(input.courseId).populate('lecturerId', 'fullName').lean()
    if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
    const courseLecturerId = String((course.lecturerId as any)?._id ?? course.lecturerId)
    if (courseLecturerId !== lecturerId) {
      return NextResponse.json({ error: 'Only the lecturer assigned to this course can send its announcements.' }, { status: 403 })
    }

    const enrolledStudents = await loadCourseStudents(course)
    const studentsById = new Map(enrolledStudents.map((student: any) => [String(student._id), student]))
    if (new Set(input.studentIds).size !== input.studentIds.length) return NextResponse.json({ error: 'The selected student list contains duplicates.' }, { status: 400 })
    const students = input.studentIds.map((id) => studentsById.get(id))
    if (students.some((student) => !student)) return NextResponse.json({ error: 'One or more selected students are not registered in this course.' }, { status: 403 })
    if (!students.length) return NextResponse.json({ error: 'This course has no selected students.' }, { status: 400 })

    const studentRecords = students as any[]
    const pushLinks = wantsPush
      ? await StudentPushSubscription.find({ studentId: { $in: studentRecords.map((student) => student._id) }, active: true }).select('studentId').lean()
      : []
    const pushLinkedStudentIds = new Set(pushLinks.map((link: any) => String(link.studentId)))
    const smsText = smsMessage(input)
    const pushText = pushMessage(input)
    const seenPhones = new Set<string>()
    const recipientRows = studentRecords.map((student) => {
      const phone = normalizeEthiopianPhone(student.phoneNumber || student.phone)
      let smsStatus: string | undefined
      let smsError: string | undefined
      if (wantsSms) {
        if (!phone) {
          smsStatus = 'FAILED'
          smsError = 'No valid Ethiopian mobile number is registered.'
        } else if (seenPhones.has(phone)) {
          smsStatus = 'SKIPPED'
          smsError = 'This phone is shared with another selected student; duplicate SMS suppressed.'
        } else {
          seenPhones.add(phone)
          smsStatus = 'PENDING'
        }
      }
      const pushLinked = wantsPush && pushLinkedStudentIds.has(String(student._id))
      const pushStatus = wantsPush ? (pushLinked ? 'PENDING' : 'NO_SUBSCRIPTION') : undefined
      return {
        studentId: student._id,
        fullName: student.fullName,
        ugr: student.ugr,
        phone: phone || student.phoneNumber || student.phone || '',
        externalId: wantsPush ? normalizeUgr(String(student.ugr)) : undefined,
        smsStatus,
        smsError,
        pushStatus,
        pushError: pushStatus === 'NO_SUBSCRIPTION' ? 'This student has not enabled push notifications.' : undefined,
        deliveryStatus: smsStatus || pushStatus,
      }
    })

    const campaign = await Notification.create({
      title: input.title,
      message: pushText,
      channel: input.channel,
      className: input.className || undefined,
      roomNumber: input.roomNumber || undefined,
      classStartTime: input.classStartTime || undefined,
      recipientType: 'course',
      courseId: course._id,
      lecturerId: (course.lecturerId as any)?._id ?? course.lecturerId,
      totalRecipients: studentRecords.length,
      excludedRecipients: recipientRows.filter((recipient) => recipient.smsStatus === 'SKIPPED' || recipient.pushStatus === 'NO_SUBSCRIPTION').length,
      status: 'PENDING',
      initiatedBy: operatorKey,
      idempotencyKey: input.requestId,
      recipients: recipientRows,
    })
    campaignId = String(campaign._id)

    if (wantsSms) {
      await SmsDelivery.insertMany(recipientRows.map((recipient) => ({
        campaignId: campaign._id,
        studentId: recipient.studentId,
        recipientPhone: normalizeEthiopianPhone(recipient.phone) ?? '',
        message: smsText,
        status: recipient.smsStatus,
        errorMessage: recipient.smsError,
        idempotencyKey: `${input.requestId}:${String(recipient.studentId)}:sms`,
        attempts: 0,
      })))
    }

    await InAppNotification.insertMany(studentRecords.map((student) => ({
      campaignId: campaign._id,
      studentId: student._id,
      title: input.title,
      message: pushText,
      lecturerName: (course.lecturerId as any)?.fullName || 'Course lecturer',
    })))

    const run = await start(deliverBroadcastWorkflow, [campaignId])
    await Notification.updateOne({ _id: campaign._id }, { $set: { workflowRunId: run.runId } })
    return initialCampaignResponse(campaignId)
  } catch (error) {
    if ((error as any)?.code === 11000 && !campaignId) {
      try {
        const duplicate = requestId && lecturerId ? await Notification.findOne({ idempotencyKey: requestId, lecturerId }).select('_id').lean() : null
        if (duplicate) return initialCampaignResponse(String(duplicate._id), 200)
      } catch { /* Return the original validation or persistence error. */ }
    }
    if (campaignId) {
      await SmsDelivery.updateMany({ campaignId, status: { $in: ['PENDING', 'SENDING'] } }, { $set: { status: 'FAILED', errorMessage: 'Delivery workflow could not be started.' } }).catch(() => undefined)
      await Notification.updateOne({ _id: campaignId }, { $set: { status: 'FAILED' } }).catch(() => undefined)
    }
    const isInputError = error instanceof z.ZodError || error instanceof SyntaxError
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Notification could not be queued.'
    return NextResponse.json({ error: message }, { status: isInputError ? 400 : 500 })
  }
}
