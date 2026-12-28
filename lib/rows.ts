import type { Db } from '@/lib/db'

export type Row = Record<string, any>

export const iso = (value: unknown): string | null =>
  value == null ? null : new Date(value as string | Date).toISOString()

export function mapUser(row: Row) {
  return {
    _id: row.id,
    name: row.name,
    email: row.email,
    role: row.role,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapLecturer(row: Row) {
  return {
    _id: row.id,
    userId: row.user_id,
    fullName: row.full_name,
    staffId: row.staff_id,
    campus: row.campus,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapClassroom(row: Row) {
  return {
    _id: row.id,
    name: row.name,
    campus: row.campus,
    latitude: row.latitude,
    longitude: row.longitude,
    radiusMeters: row.radius_meters,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapCourse(row: Row, extra: { studentIds?: string[]; lecturer?: Row | null } = {}) {
  const course: Row = {
    _id: row.id,
    code: row.code,
    name: row.name,
    lecturerId: extra.lecturer
      ? { _id: extra.lecturer.id, fullName: extra.lecturer.full_name, staffId: extra.lecturer.staff_id }
      : row.lecturer_id,
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
  if (extra.studentIds) course.studentIds = extra.studentIds
  return course
}

export function mapStudent(row: Row, extra: { registeredCourses?: string[]; registeredCourseIds?: string[] } = {}) {
  return {
    _id: row.id,
    userId: row.user_id ?? undefined,
    fullName: row.full_name,
    ugr: row.ugr,
    department: row.department,
    campus: row.campus,
    phoneNumber: row.phone_number ?? undefined,
    phone: row.phone ?? undefined,
    registeredCourses: extra.registeredCourses ?? [],
    registeredCourseIds: extra.registeredCourseIds ?? [],
    ...(row.azure_face_person_id != null ? { azureFacePersonId: row.azure_face_person_id } : {}),
    ...(row.face_enrolled_at != null ? { faceEnrolledAt: iso(row.face_enrolled_at) } : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapSession(row: Row) {
  return {
    _id: row.id,
    courseId: row.course_id,
    lecturerId: row.lecturer_id,
    classroomId: row.classroom_id,
    startsAt: iso(row.starts_at),
    endsAt: iso(row.ends_at),
    expiresAt: iso(row.expires_at),
    gracePeriodMinutes: row.grace_period_minutes,
    status: row.status,
    ...(row.closed_at != null ? { closedAt: iso(row.closed_at) } : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapAttendanceRecord(row: Row) {
  return {
    _id: row.id,
    studentId: row.student_id,
    sessionId: row.session_id,
    courseId: row.course_id,
    studentFullName: row.student_full_name,
    ugr: row.ugr,
    course: row.course,
    courseCode: row.course_code,
    lecturer: row.lecturer,
    classroom: row.classroom,
    campus: row.campus,
    date: iso(row.date),
    checkInTime: iso(row.check_in_time),
    status: row.status,
    faceVerificationStatus: row.face_verification_status,
    geolocationVerificationStatus: row.geolocation_verification_status,
    qrVerificationStatus: row.qr_verification_status,
    ...(row.device_info != null ? { deviceInfo: row.device_info } : {}),
    ...(row.ip_address != null ? { ipAddress: row.ip_address } : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapNotificationRecipient(row: Row) {
  return {
    ...(row.student_id != null ? { studentId: row.student_id } : {}),
    ...(row.full_name != null ? { fullName: row.full_name } : {}),
    ...(row.ugr != null ? { ugr: row.ugr } : {}),
    ...(row.phone != null ? { phone: row.phone } : {}),
    ...(row.subscription_id != null ? { subscriptionId: row.subscription_id } : {}),
    ...(row.delivery_status != null ? { deliveryStatus: row.delivery_status } : {}),
    ...(row.sms_status != null ? { smsStatus: row.sms_status } : {}),
    ...(row.sms_provider_message_id != null ? { smsProviderMessageId: row.sms_provider_message_id } : {}),
    ...(row.sms_error != null ? { smsError: row.sms_error } : {}),
    ...(row.push_status != null ? { pushStatus: row.push_status } : {}),
    ...(row.push_provider_id != null ? { pushProviderId: row.push_provider_id } : {}),
    ...(row.push_error != null ? { pushError: row.push_error } : {}),
    ...(row.ok != null ? { ok: row.ok } : {}),
    ...(row.provider_id != null ? { providerId: row.provider_id } : {}),
    ...(row.error != null ? { error: row.error } : {}),
  }
}

export function mapNotification(
  row: Row,
  options: {
    recipients?: Row[]
    course?: { id: string; code: string; name: string } | null
    lecturer?: { id: string; full_name: string } | null
  } = {},
) {
  const notification: Row = {
    _id: row.id,
    title: row.title ?? '',
    message: row.message,
    channel: row.channel ?? 'SMS',
    ...(row.class_name != null ? { className: row.class_name } : {}),
    ...(row.room_number != null ? { roomNumber: row.room_number } : {}),
    ...(row.class_start_time != null ? { classStartTime: row.class_start_time } : {}),
    ...(options.lecturer
      ? { lecturerId: { _id: options.lecturer.id, fullName: options.lecturer.full_name } }
      : row.lecturer_id != null ? { lecturerId: row.lecturer_id } : {}),
    recipientType: row.recipient_type,
    ...(row.department != null ? { department: row.department } : {}),
    ...(options.course
      ? { courseId: { _id: options.course.id, code: options.course.code, name: options.course.name } }
      : row.course_id != null ? { courseId: row.course_id } : {}),
    totalRecipients: row.total_recipients,
    excludedRecipients: row.excluded_recipients,
    successfulMessages: row.successful_messages,
    failedMessages: row.failed_messages,
    smsSuccessfulMessages: row.sms_successful_messages,
    smsQueuedMessages: row.sms_queued_messages,
    smsSentMessages: row.sms_sent_messages,
    smsDeliveredMessages: row.sms_delivered_messages,
    smsFailedMessages: row.sms_failed_messages,
    smsTestMessages: row.sms_test_messages,
    pushSuccessfulMessages: row.push_successful_messages,
    pushQueuedMessages: row.push_queued_messages,
    pushFailedMessages: row.push_failed_messages,
    pushSkippedMessages: row.push_skipped_messages,
    status: row.status,
    initiatedBy: row.initiated_by,
    ...(row.idempotency_key != null ? { idempotencyKey: row.idempotency_key } : {}),
    ...(row.workflow_run_id != null ? { workflowRunId: row.workflow_run_id } : {}),
    recipients: (options.recipients ?? []).map(mapNotificationRecipient),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
  return notification
}

export function mapSmsDelivery(row: Row) {
  return {
    _id: row.id,
    campaignId: row.campaign_id,
    ...(row.student_id != null ? { studentId: row.student_id } : {}),
    recipientPhone: row.recipient_phone,
    message: row.message,
    ...(row.provider_message_id != null ? { providerMessageId: row.provider_message_id } : {}),
    ...(row.provider_request_id != null ? { providerRequestId: row.provider_request_id } : {}),
    ...(row.provider_network != null ? { providerNetwork: row.provider_network } : {}),
    ...(row.credits_used != null ? { creditsUsed: row.credits_used } : {}),
    ...(row.idempotency_key != null ? { idempotencyKey: row.idempotency_key } : {}),
    status: row.status,
    attempts: row.attempts,
    ...(row.next_attempt_at != null ? { nextAttemptAt: iso(row.next_attempt_at) } : {}),
    ...(row.last_attempt_at != null ? { lastAttemptAt: iso(row.last_attempt_at) } : {}),
    webhookDeliveryIds: row.webhook_delivery_ids ?? [],
    ...(row.error_message != null ? { errorMessage: row.error_message } : {}),
    ...(row.sent_at != null ? { sentAt: iso(row.sent_at) } : {}),
    ...(row.delivered_at != null ? { deliveredAt: iso(row.delivered_at) } : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export function mapInAppNotification(row: Row) {
  return {
    _id: row.id,
    campaignId: row.campaign_id,
    ...(row.student_id != null ? { studentId: row.student_id } : {}),
    ...(row.title != null ? { title: row.title } : {}),
    message: row.message,
    ...(row.lecturer_name != null ? { lecturerName: row.lecturer_name } : {}),
    ...(row.read_at != null ? { readAt: iso(row.read_at) } : {}),
    createdAt: iso(row.created_at),
    updatedAt: iso(row.updated_at),
  }
}

export type EnrollmentCourse = { _id: string; code: string; name: string }

export async function loadEnrollmentsByStudent(sql: Db, studentIds: string[]) {
  const byStudent = new Map<string, EnrollmentCourse[]>()
  if (!studentIds.length) return byStudent
  const rows = await sql`select e.student_id, c.id, c.code, c.name
    from public.course_enrollments e
    join public.courses c on c.id = e.course_id
    where e.student_id in ${sql(studentIds)}
    order by c.created_at asc, c.code asc`
  for (const row of rows) {
    const list = byStudent.get(row.student_id) ?? []
    list.push({ _id: row.id, code: row.code, name: row.name })
    byStudent.set(row.student_id, list)
  }
  return byStudent
}

export async function loadEnrollmentStudentIds(sql: Db, courseIds: string[]) {
  const byCourse = new Map<string, string[]>()
  if (!courseIds.length) return byCourse
  const rows = await sql`select course_id, student_id from public.course_enrollments where course_id in ${sql(courseIds)}`
  for (const row of rows) {
    const list = byCourse.get(row.course_id) ?? []
    list.push(row.student_id)
    byCourse.set(row.course_id, list)
  }
  return byCourse
}

export const LEGACY_COURSE_CODE = /^(CS)?301$/i
export const LEGACY_COURSE_NAME = /^data structures?$/i
export const isLegacyCourse = (course: { code?: unknown; name?: unknown }) =>
  LEGACY_COURSE_CODE.test(String(course.code ?? '').trim()) || LEGACY_COURSE_NAME.test(String(course.name ?? '').trim())
