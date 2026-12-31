import { NextResponse } from 'next/server'
import { start } from 'workflow/api'
import { z } from 'zod'
import { getSql, isUniqueViolation, type Db } from '@/lib/db'
import { mapInAppNotification, mapNotification, mapSmsDelivery } from '@/lib/rows'
import { pushConfigured } from '@/lib/onesignal'
import { broadcastTestOnly, normalizeEthiopianPhone, smsConfigured, smsConfigurationMessage, smsTestMode } from '@/lib/sms'
import { deliverBroadcastWorkflow } from '@/workflows/broadcast'
import { isDenied, requireAnyApiActor, requireApiActor } from '@/lib/auth/guards'
import { canStaffViewCourse, loadCourseRef, visibleStudentIds } from '@/lib/auth/scope'
import type { Actor } from '@/lib/auth/actor'

const MAX_RECIPIENTS = 200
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
  const { subscriptionId: _subscriptionId, ...safeRecipient } = recipient
  return { ...safeRecipient, phone: maskPhone(recipient.phone) }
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

function relations(row: any) {
  return {
    course: row.course__id ? { id: row.course__id, code: row.course__code, name: row.course__name } : null,
    lecturer: row.lecturer__id ? { id: row.lecturer__id, full_name: row.lecturer__full_name } : null,
  }
}

async function loadCampaign(sql: Db, campaignId: string) {
  const [row] = await sql`select n.*, c.id as course__id, c.code as course__code, c.name as course__name, l.id as lecturer__id, l.full_name as lecturer__full_name
    from public.notifications n
    left join public.courses c on c.id = n.course_id
    left join public.lecturers l on l.id = n.lecturer_id
    where n.id = ${campaignId} limit 1`
  if (!row) return null
  const recipients = await sql`select * from public.notification_recipients where campaign_id = ${campaignId} order by full_name asc nulls last, created_at asc`
  return mapNotification(row, { recipients, ...relations(row) })
}

async function loadCourseStudents(sql: Db, courseId: string) {
  return sql`select s.id, s.user_id, s.full_name, s.ugr, s.phone_number, s.phone, s.department
    from public.course_enrollments e
    join public.students s on s.id = e.student_id
    where e.course_id = ${courseId}
    order by s.full_name asc`
}

async function canViewCampaign(sql: Db, actor: Actor, campaignId: string) {
  if (actor.user.role === 'ADMIN') return true
  const [row] = await sql`select n.lecturer_id, n.department_id, c.lecturer_id as course_lecturer_id, c.department_id as course_department_id
    from public.notifications n left join public.courses c on c.id = n.course_id
    where n.id = ${campaignId} limit 1`
  if (!row) return false
  if (actor.user.role === 'HOD') return Boolean(actor.departmentId) && (row.department_id === actor.departmentId || row.course_department_id === actor.departmentId)
  if (actor.user.role === 'LECTURER') return Boolean(actor.lecturer) && (row.lecturer_id === actor.lecturer!.id || row.course_lecturer_id === actor.lecturer!.id)
  return false
}

export async function GET(request: Request) {
  const guard = await requireAnyApiActor()
  if (isDenied(guard)) return guard
  const actor = guard
  try {
    const sql = getSql()
    const params = new URL(request.url).searchParams
    const studentId = params.get('studentId')
    const campaignId = params.get('campaignId')
    const courseId = params.get('courseId')

    if (actor.user.role === 'STUDENT') {
      if (!actor.student) return NextResponse.json({ error: 'No student record is linked to this account.' }, { status: 403 })
      if (studentId && studentId !== actor.student.id) return NextResponse.json({ error: 'You can only view your own notifications.' }, { status: 403 })
      if (campaignId || courseId) return NextResponse.json({ error: 'You do not have access to that data.' }, { status: 403 })
      const rows = await sql`select * from public.in_app_notifications where student_id = ${actor.student.id} order by created_at desc limit 100`
      return NextResponse.json({ notifications: rows.map(mapInAppNotification) })
    }

    if (campaignId) {
      if (!await canViewCampaign(sql, actor, campaignId)) return NextResponse.json({ error: 'You do not have access to that campaign.' }, { status: 403 })
      const campaign = await loadCampaign(sql, campaignId)
      if (!campaign) return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 })
      const deliveries = (await sql`select * from public.sms_deliveries where campaign_id = ${campaignId} order by created_at asc`).map(mapSmsDelivery)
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
        campaign: { ...safeCampaign, courseName: campaign.courseId?.name, lecturerName: campaign.lecturerId?.fullName },
        summary: `${campaign.smsSentMessages ?? 0} sent, ${campaign.smsFailedMessages ?? 0} failed, ${campaign.smsQueuedMessages ?? 0} queued`,
        results,
        deliveries: deliveries.map((delivery: any) => ({ ...delivery, recipientPhone: maskPhone(delivery.recipientPhone) })),
      })
    }
    if (studentId) {
      const allowedStudents = await visibleStudentIds(sql, actor)
      if (allowedStudents !== 'all' && !allowedStudents.includes(studentId)) {
        return NextResponse.json({ error: 'You do not have access to that student.' }, { status: 403 })
      }
      const rows = await sql`select * from public.in_app_notifications where student_id = ${studentId} order by created_at desc limit 100`
      return NextResponse.json({ notifications: rows.map(mapInAppNotification) })
    }
    if (courseId) {
      if (!/^[a-f\d]{24}$/i.test(courseId)) return NextResponse.json({ error: 'A valid courseId is required.' }, { status: 400 })
      const courseRef = await loadCourseRef(sql, courseId)
      if (!courseRef) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      if (!canStaffViewCourse(actor, courseRef)) return NextResponse.json({ error: 'You do not have access to this course.' }, { status: 403 })
      const [course] = await sql`select c.id, c.code, c.name, l.full_name as lecturer__full_name
        from public.courses c left join public.lecturers l on l.id = c.lecturer_id where c.id = ${courseId} limit 1`
      if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      const students = await loadCourseStudents(sql, course.id)
      const subscriptions = students.length
        ? await sql`select student_id, subscription_id from public.student_push_subscriptions where student_id in ${sql(students.map((student: any) => student.id))}`
        : []
      const subscriptionsByStudent = new Map(subscriptions.map((item: any) => [String(item.student_id), item.subscription_id]))
      return NextResponse.json({
        course: { _id: String(course.id), code: course.code, name: course.name, lecturerName: course.lecturer__full_name || 'Course lecturer' },
        students: students.map((student: any) => ({
          _id: String(student.id), fullName: student.full_name, ugr: student.ugr,
          department: student.department,
          pushSubscriptionId: subscriptionsByStudent.get(String(student.id)) ?? '',
        })),
      })
    }

    const campaignScope = actor.user.role === 'ADMIN'
      ? sql`true`
      : actor.user.role === 'HOD'
        ? sql`(n.department_id = ${actor.departmentId} or c.department_id = ${actor.departmentId})`
        : sql`(n.lecturer_id = ${actor.lecturer?.id ?? null} or c.lecturer_id = ${actor.lecturer?.id ?? null})`
    const courseScope = actor.user.role === 'ADMIN'
      ? sql`true`
      : actor.user.role === 'HOD'
        ? sql`c.department_id = ${actor.departmentId}`
        : sql`c.lecturer_id = ${actor.lecturer?.id ?? null}`
    const [notificationRows, courseRows] = await Promise.all([
      sql`select n.*, c.id as course__id, c.code as course__code, c.name as course__name, l.id as lecturer__id, l.full_name as lecturer__full_name
        from public.notifications n
        left join public.courses c on c.id = n.course_id
        left join public.lecturers l on l.id = n.lecturer_id
        where ${campaignScope}
        order by n.created_at desc limit 100`,
      sql`select c.id, c.code, c.name, l.full_name as lecturer__full_name
        from public.courses c left join public.lecturers l on l.id = c.lecturer_id
        where ${courseScope}
        order by c.name asc`,
    ])
    const recipientRows = notificationRows.length
      ? await sql`select * from public.notification_recipients where campaign_id in ${sql(notificationRows.map((row: any) => row.id))} order by full_name asc nulls last, created_at asc`
      : []
    const recipientsByCampaign = new Map<string, any[]>()
    for (const recipient of recipientRows) {
      const list = recipientsByCampaign.get(recipient.campaign_id) ?? []
      list.push(recipient)
      recipientsByCampaign.set(recipient.campaign_id, list)
    }
    const safeHistory = notificationRows.map((row: any) => {
      const campaign = mapNotification(row, { recipients: recipientsByCampaign.get(row.id) ?? [], ...relations(row) })
      return {
        ...campaign,
        channel: campaign.channel ?? 'SMS',
        courseName: campaign.courseId?.name || 'Course unavailable',
        lecturerName: campaign.lecturerId?.fullName || 'Course lecturer',
        recipients: (campaign.recipients ?? []).map(safeCampaignRecipient),
      }
    })
    const visibleCourses = courseRows.filter((course: any) => !/^(CS)?301$/i.test(String(course.code ?? '').trim()) && !/^data structures?$/i.test(String(course.name ?? '').trim()))
    return NextResponse.json({
      notifications: safeHistory,
      configured: smsConfigured(),
      smsConfigurationMessage,
      smsTestMode: smsTestMode(),
      broadcastTestOnly: broadcastTestOnly(),
      pushConfigured: pushConfigured(),
      pushConfigurationMessage: 'Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only Vercel environment variables.',
      courses: visibleCourses.map((course: any) => ({
        _id: String(course.id), code: course.code, name: course.name,
        lecturerName: course.lecturer__full_name || 'Course lecturer',
      })),
    })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load notification data.' }, { status: 500 })
  }
}

async function initialCampaignResponse(campaignId: string, statusCode = 202) {
  const sql = getSql()
  const [campaign, deliveries] = await Promise.all([
    loadCampaign(sql, campaignId),
    sql`select * from public.sms_deliveries where campaign_id = ${campaignId} order by created_at asc`.then((rows) => rows.map(mapSmsDelivery)),
  ])
  if (!campaign) return NextResponse.json({ error: 'Campaign was not found.' }, { status: 404 })
  const smsSent = deliveries.filter((delivery: any) => delivery.status === 'SENT' || delivery.status === 'DELIVERED').length
  const smsFailed = deliveries.filter((delivery: any) => delivery.status === 'FAILED').length
  const smsQueued = deliveries.filter((delivery: any) => delivery.status === 'PENDING' || delivery.status === 'SENDING' || delivery.status === 'QUEUED').length
  const smsSkipped = deliveries.filter((delivery: any) => delivery.status === 'SKIPPED').length
  const smsTested = deliveries.filter((delivery: any) => delivery.status === 'TEST_PASSED').length
  const pushStatuses = (campaign.recipients ?? []).map((recipient: any) => String(recipient.pushStatus || ''))
  const pushAccepted = pushStatuses.filter((status: string) => status === 'QUEUED' || status === 'SENT').length
  const pushFailed = pushStatuses.filter((status: string) => status === 'FAILED').length
  const pushSkipped = pushStatuses.filter((status: string) => status === 'NO_SUBSCRIPTION').length
  const smsSummary = smsTested
    ? `SMS test mode: ${smsTested} passed validation; no SMS was sent or charged.`
    : `${smsSent} sent, ${smsFailed} failed, ${smsQueued} queued${smsSkipped ? `, ${smsSkipped} skipped` : ''}`
  const pushSummary = `Push: ${pushAccepted} accepted, ${pushFailed} failed, ${pushSkipped} without subscription`
  const summary = campaign.channel === 'PUSH' ? pushSummary : campaign.channel === 'BOTH' ? `${smsSummary}; ${pushSummary}` : smsSummary
  return NextResponse.json({
    campaign: { ...campaign, recipients: (campaign.recipients ?? []).map(safeCampaignRecipient), courseName: campaign.courseId?.name, lecturerName: campaign.lecturerId?.fullName },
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
  const guard = await requireApiActor(['LECTURER', 'HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  let campaignId = ''
  let requestId = ''
  let sql: Db | undefined
  try {
    const input = requestSchema.parse(await request.json())
    requestId = input.requestId
    const wantsSms = input.channel === 'SMS' || input.channel === 'BOTH'
    const wantsPush = input.channel === 'PUSH' || input.channel === 'BOTH'
    if (smsTestMode() && input.channel === 'BOTH') return NextResponse.json({ error: 'SMS test mode validates SMS only. Disable it before sending both channels.' }, { status: 400 })
    if (wantsSms && !smsConfigured()) return NextResponse.json({ error: smsConfigurationMessage }, { status: 503 })
    if (wantsPush && !pushConfigured()) return NextResponse.json({ error: 'Set ONESIGNAL_REST_API_KEY and ONESIGNAL_APP_ID as server-only Vercel environment variables.' }, { status: 503 })

    sql = getSql()
    const [duplicate] = await sql`select id from public.notifications where idempotency_key = ${input.requestId} limit 1`
    if (duplicate) return initialCampaignResponse(String(duplicate.id), 200)

    const operatorKey = `user:${actor.user.id}`
    const [{ count: recentCampaigns }] = await sql`select count(*)::int as count from public.notifications where initiated_by = ${operatorKey} and created_at >= now() - interval '1 hour'`
    const [lastCampaign] = await sql`select id from public.notifications where initiated_by = ${operatorKey} and created_at >= now() - interval '1 minute' limit 1`
    if (lastCampaign || recentCampaigns >= 3) return NextResponse.json({ error: 'Rate limit reached. Wait at least one minute between campaigns and send no more than three campaigns per hour.' }, { status: 429 })

    const [course] = await sql`select c.id, c.code, c.name, c.lecturer_id, c.department_id, l.full_name as lecturer__full_name
      from public.courses c left join public.lecturers l on l.id = c.lecturer_id
      where c.id = ${input.courseId} limit 1`
    if (!course) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
    if (!canStaffViewCourse(actor, { lecturer_id: course.lecturer_id, department_id: course.department_id ?? null })) {
      return NextResponse.json({ error: 'You can only notify students in courses you manage.' }, { status: 403 })
    }
    const enrolledStudents = await loadCourseStudents(sql, course.id)
    const studentsById = new Map(enrolledStudents.map((student: any) => [String(student.id), student]))
    if (new Set(input.studentIds).size !== input.studentIds.length) return NextResponse.json({ error: 'The selected student list contains duplicates.' }, { status: 400 })
    const students = input.studentIds.map((id) => studentsById.get(id))
    if (students.some((student) => !student)) return NextResponse.json({ error: 'One or more selected students are not registered in this course.' }, { status: 403 })
    if (!students.length) return NextResponse.json({ error: 'This course has no selected students.' }, { status: 400 })

    const studentRecords = students as any[]
    if (broadcastTestOnly() && smsConfigured()) {
      if (input.channel !== 'SMS') return NextResponse.json({ error: 'Test-only broadcast mode allows SMS only; push is disabled until the guard is removed.' }, { status: 403 })
      if (!smsTestMode()) {
        const allowedPhone = normalizeEthiopianPhone(process.env.TEST_PHONE_NUMBER)
        if (!allowedPhone) return NextResponse.json({ error: 'Live test mode requires a valid TEST_PHONE_NUMBER server environment variable.' }, { status: 503 })
        if (studentRecords.length !== 1) return NextResponse.json({ error: 'Live test-only mode allows one SMS recipient.' }, { status: 403 })
        const recipientPhone = normalizeEthiopianPhone(studentRecords[0].phone_number || studentRecords[0].phone)
        if (!recipientPhone || recipientPhone !== allowedPhone) return NextResponse.json({ error: 'Live test-only mode only allows the configured test phone number.' }, { status: 403 })
      }
    }
    const mappings = wantsPush
      ? await sql`select student_id, subscription_id from public.student_push_subscriptions where student_id in ${sql(studentRecords.map((student) => student.id))}`
      : []
    const mappingByStudent = new Map(mappings.map((mapping: any) => [String(mapping.student_id), mapping.subscription_id]))
    const smsText = smsMessage(input)
    const pushText = pushMessage(input)
    const seenPhones = new Set<string>()
    const recipientRows = studentRecords.map((student) => {
      const phone = normalizeEthiopianPhone(student.phone_number || student.phone)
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
      const subscriptionId = mappingByStudent.get(String(student.id))
      return {
        studentId: student.id,
        fullName: student.full_name,
        ugr: student.ugr,
        phone: phone || student.phone_number || student.phone || '',
        subscriptionId,
        smsStatus,
        smsError,
        pushStatus: wantsPush ? (subscriptionId ? 'PENDING' : 'NO_SUBSCRIPTION') : undefined,
        pushError: wantsPush && !subscriptionId ? 'No OneSignal subscription is linked to this student.' : undefined,
        deliveryStatus: smsStatus || (wantsPush ? (subscriptionId ? 'PENDING' : 'NO_SUBSCRIPTION') : undefined),
      }
    })
    const lecturerId = course.lecturer_id ?? null
    const lecturerName = course.lecturer__full_name || 'Course lecturer'
    const excludedRecipients = recipientRows.filter((recipient) => recipient.smsStatus === 'SKIPPED' || recipient.pushStatus === 'NO_SUBSCRIPTION').length

    campaignId = await sql.begin(async (tx) => {
      const [campaignRow] = await tx`insert into public.notifications
        (title, message, channel, class_name, room_number, class_start_time, recipient_type, course_id, lecturer_id, department_id, total_recipients, excluded_recipients, status, initiated_by, idempotency_key)
        values (${input.title}, ${pushText}, ${input.channel}, ${input.className || null}, ${input.roomNumber || null}, ${input.classStartTime || null}, 'course', ${course.id}, ${lecturerId}, ${course.department_id ?? null}, ${studentRecords.length}, ${excludedRecipients}, 'PENDING', ${operatorKey}, ${input.requestId})
        returning id`
      await tx`insert into public.notification_recipients ${tx(recipientRows.map((recipient) => ({
        campaign_id: campaignRow.id,
        student_id: recipient.studentId,
        full_name: recipient.fullName,
        ugr: recipient.ugr,
        phone: recipient.phone,
        subscription_id: recipient.subscriptionId ?? null,
        delivery_status: recipient.deliveryStatus ?? null,
        sms_status: recipient.smsStatus ?? null,
        sms_error: recipient.smsError ?? null,
        push_status: recipient.pushStatus ?? null,
        push_error: recipient.pushError ?? null,
      })), 'campaign_id', 'student_id', 'full_name', 'ugr', 'phone', 'subscription_id', 'delivery_status', 'sms_status', 'sms_error', 'push_status', 'push_error')}`
      if (wantsSms) {
        await tx`insert into public.sms_deliveries ${tx(recipientRows.map((recipient) => ({
          campaign_id: campaignRow.id,
          student_id: recipient.studentId,
          recipient_phone: normalizeEthiopianPhone(recipient.phone) ?? '',
          message: smsText,
          status: recipient.smsStatus,
          error_message: recipient.smsError ?? null,
          idempotency_key: `${requestId}:${recipient.studentId}:sms`,
          attempts: 0,
        })), 'campaign_id', 'student_id', 'recipient_phone', 'message', 'status', 'error_message', 'idempotency_key', 'attempts')}`
      }
      await tx`insert into public.in_app_notifications ${tx(studentRecords.map((student) => ({
        campaign_id: campaignRow.id,
        student_id: student.id,
        user_id: student.user_id ?? null,
        author_user_id: actor.user.id,
        title: input.title,
        message: pushText,
        lecturer_name: lecturerName,
      })), 'campaign_id', 'student_id', 'user_id', 'author_user_id', 'title', 'message', 'lecturer_name')}`
      return campaignRow.id as string
    })

    const run = await start(deliverBroadcastWorkflow, [campaignId])
    await sql`update public.notifications set workflow_run_id = ${run.runId} where id = ${campaignId}`
    return initialCampaignResponse(campaignId)
  } catch (error) {
    if (sql && isUniqueViolation(error) && !campaignId) {
      try {
        const [duplicate] = requestId ? await sql`select id from public.notifications where idempotency_key = ${requestId} limit 1` : []
        if (duplicate) return initialCampaignResponse(String(duplicate.id), 200)
      } catch { /* Return the original validation or persistence error. */ }
    }
    if (sql && campaignId) {
      await sql`update public.sms_deliveries set status = 'FAILED', error_message = 'Delivery workflow could not be started.'
        where campaign_id = ${campaignId} and status in ('PENDING', 'SENDING')`.catch(() => undefined)
      await sql`update public.notifications set status = 'FAILED' where id = ${campaignId}`.catch(() => undefined)
    }
    const isInputError = error instanceof z.ZodError || error instanceof SyntaxError
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Notification could not be queued.'
    return NextResponse.json({ error: message }, { status: isInputError ? 400 : 500 })
  }
}
