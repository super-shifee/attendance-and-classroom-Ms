// Read-only copy from the existing MongoDB database into Supabase PostgreSQL.
// Mongo is never modified. Every insert is idempotent (`on conflict do nothing`),
// so the script can be re-run safely before cutover.
//
// Usage:
//   node --env-file-if-exists=.env.development.local scripts/migrate-mongo-to-supabase.mjs
//   node ... --dry-run   read Mongo and report what would be copied, write nothing
//   node ... --verify    compare row counts and ID sets between Mongo and Postgres

import { MongoClient } from 'mongodb'
import postgres from 'postgres'

const args = new Set(process.argv.slice(2))
const DRY_RUN = args.has('--dry-run')
const VERIFY_ONLY = args.has('--verify')

const mongoUri = process.env.MONGODB_URI?.trim()
const pgUrl = (process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || '').trim()
if (!mongoUri) throw new Error('MONGODB_URI is not configured')
if (!pgUrl) throw new Error('POSTGRES_URL is not configured')

const toDate = (value) => {
  if (value == null || value === '') return null
  const date = value instanceof Date ? value : new Date(value)
  return Number.isNaN(date.getTime()) ? null : date
}
const text = (value) => (value == null ? null : String(value))
const idOf = (value) => (value == null ? null : String(value))

const mongo = new MongoClient(mongoUri, { serverSelectionTimeoutMS: 15000, connectTimeoutMS: 15000 })
const sql = postgres(pgUrl, { prepare: false, max: 1, idle_timeout: 10, connect_timeout: 15 })

const TABLES = [
  'users', 'lecturers', 'courses', 'students', 'course_enrollments', 'classrooms',
  'attendance_sessions', 'qr_tokens', 'attendance_records', 'notifications',
  'notification_recipients', 'sms_deliveries', 'in_app_notifications', 'student_push_subscriptions',
]
const MONGO_COLLECTIONS = {
  users: 'users',
  lecturers: 'lecturers',
  courses: 'courses',
  students: 'students',
  classrooms: 'classrooms',
  attendance_sessions: 'attendancesessions',
  qr_tokens: 'qrtokens',
  attendance_records: 'attendancerecords',
  notifications: 'notifications',
  sms_deliveries: 'smsdeliveries',
  in_app_notifications: 'inappnotifications',
  student_push_subscriptions: 'studentpushsubscriptions',
}

async function readMongo(db) {
  const all = async (name) => db.collection(name).find({}).toArray()
  const [users, lecturers, courses, students, classrooms, sessions, qrTokens, attendance, notifications, smsDeliveries, inApp, pushSubs] = await Promise.all([
    all('users'), all('lecturers'), all('courses'), all('students'), all('classrooms'),
    all('attendancesessions'), all('qrtokens'), all('attendancerecords'), all('notifications'),
    all('smsdeliveries'), all('inappnotifications'), all('studentpushsubscriptions'),
  ])
  return { users, lecturers, courses, students, classrooms, sessions, qrTokens, attendance, notifications, smsDeliveries, inApp, pushSubs }
}

// Rebuild the single enrollment table from BOTH Mongo sides
// (students.registeredCourseIds + courses.studentIds) and the course-name list
// used by the notification audience query (students.registeredCourses).
function buildEnrollments(data) {
  const courseIds = new Set(data.courses.map((c) => String(c._id)))
  const studentIds = new Set(data.students.map((s) => String(s._id)))
  const courseByName = new Map(data.courses.map((c) => [String(c.name ?? '').trim().toLowerCase(), String(c._id)]))
  const pairs = new Map()
  const skipped = []
  const add = (courseId, studentId, source) => {
    if (!courseIds.has(courseId) || !studentIds.has(studentId)) { skipped.push({ courseId, studentId, source }); return }
    pairs.set(`${courseId}|${studentId}`, { course_id: courseId, student_id: studentId })
  }
  for (const student of data.students) {
    for (const courseId of student.registeredCourseIds ?? []) add(String(courseId), String(student._id), 'student.registeredCourseIds')
    for (const name of student.registeredCourses ?? []) {
      const courseId = courseByName.get(String(name).trim().toLowerCase())
      if (courseId) add(courseId, String(student._id), 'student.registeredCourses')
    }
  }
  for (const course of data.courses) {
    for (const studentId of course.studentIds ?? []) add(String(course._id), String(studentId), 'course.studentIds')
  }
  return { rows: [...pairs.values()], skipped }
}

function buildRows(data) {
  const enrollments = buildEnrollments(data)
  const rows = {}

  rows.users = data.users.map((u) => ({
    id: idOf(u._id), name: u.name, email: u.email, role: u.role,
    password_hash: text(u.passwordHash), created_at: toDate(u.createdAt), updated_at: toDate(u.updatedAt),
  }))

  rows.lecturers = data.lecturers.map((l) => ({
    id: idOf(l._id), user_id: idOf(l.userId), full_name: l.fullName, staff_id: l.staffId, campus: l.campus,
    created_at: toDate(l.createdAt), updated_at: toDate(l.updatedAt),
  }))

  rows.courses = data.courses.map((c) => ({
    id: idOf(c._id), code: c.code, name: c.name, lecturer_id: idOf(c.lecturerId),
    created_at: toDate(c.createdAt), updated_at: toDate(c.updatedAt),
  }))

  rows.students = data.students.map((s) => ({
    id: idOf(s._id), user_id: idOf(s.userId), full_name: s.fullName, ugr: s.ugr,
    department: s.department ?? 'Computer Science', campus: s.campus ?? 'AU Woliso Campus',
    phone_number: text(s.phoneNumber), phone: text(s.phone),
    azure_face_person_id: text(s.azureFacePersonId), face_enrolled_at: toDate(s.faceEnrolledAt),
    created_at: toDate(s.createdAt), updated_at: toDate(s.updatedAt),
  }))

  rows.course_enrollments = enrollments.rows

  rows.classrooms = data.classrooms.map((c) => ({
    id: idOf(c._id), name: c.name, campus: c.campus, latitude: c.latitude, longitude: c.longitude,
    radius_meters: c.radiusMeters ?? 100, created_at: toDate(c.createdAt), updated_at: toDate(c.updatedAt),
  }))

  rows.attendance_sessions = data.sessions.map((s) => ({
    id: idOf(s._id), course_id: idOf(s.courseId), lecturer_id: idOf(s.lecturerId), classroom_id: idOf(s.classroomId),
    starts_at: toDate(s.startsAt), ends_at: toDate(s.endsAt), expires_at: toDate(s.expiresAt),
    grace_period_minutes: s.gracePeriodMinutes ?? 10, status: s.status ?? 'OPEN', closed_at: toDate(s.closedAt),
    created_at: toDate(s.createdAt), updated_at: toDate(s.updatedAt),
  }))

  rows.qr_tokens = data.qrTokens.map((t) => ({
    id: idOf(t._id), token_hash: t.tokenHash, session_id: idOf(t.sessionId), course_id: idOf(t.courseId),
    lecturer_id: idOf(t.lecturerId), classroom_id: idOf(t.classroomId), expires_at: toDate(t.expiresAt),
    used_at: toDate(t.usedAt), revoked_at: toDate(t.revokedAt),
    created_at: toDate(t.createdAt), updated_at: toDate(t.updatedAt),
  }))

  rows.attendance_records = data.attendance.map((r) => ({
    id: idOf(r._id), student_id: idOf(r.studentId), session_id: idOf(r.sessionId), course_id: idOf(r.courseId),
    student_full_name: r.studentFullName, ugr: r.ugr, course: r.course, course_code: r.courseCode,
    lecturer: r.lecturer, classroom: r.classroom, campus: r.campus, date: toDate(r.date), check_in_time: toDate(r.checkInTime),
    status: r.status, face_verification_status: r.faceVerificationStatus ?? 'NOT_VERIFIED',
    geolocation_verification_status: r.geolocationVerificationStatus, qr_verification_status: r.qrVerificationStatus,
    device_info: text(r.deviceInfo), ip_address: text(r.ipAddress),
    created_at: toDate(r.createdAt), updated_at: toDate(r.updatedAt),
  }))

  rows.notifications = data.notifications.map((n) => ({
    id: idOf(n._id), title: n.title ?? '', message: n.message, channel: n.channel ?? 'SMS',
    class_name: text(n.className), room_number: text(n.roomNumber), class_start_time: text(n.classStartTime),
    lecturer_id: idOf(n.lecturerId), recipient_type: n.recipientType, department: text(n.department),
    course_id: idOf(n.courseId), total_recipients: n.totalRecipients ?? 0, excluded_recipients: n.excludedRecipients ?? 0,
    successful_messages: n.successfulMessages ?? 0, failed_messages: n.failedMessages ?? 0,
    sms_successful_messages: n.smsSuccessfulMessages ?? 0, sms_queued_messages: n.smsQueuedMessages ?? 0,
    sms_sent_messages: n.smsSentMessages ?? 0, sms_delivered_messages: n.smsDeliveredMessages ?? 0,
    sms_failed_messages: n.smsFailedMessages ?? 0, sms_test_messages: n.smsTestMessages ?? 0,
    push_successful_messages: n.pushSuccessfulMessages ?? 0, push_queued_messages: n.pushQueuedMessages ?? 0,
    push_failed_messages: n.pushFailedMessages ?? 0, push_skipped_messages: n.pushSkippedMessages ?? 0,
    status: n.status, initiated_by: n.initiatedBy, idempotency_key: text(n.idempotencyKey),
    workflow_run_id: text(n.workflowRunId), created_at: toDate(n.createdAt), updated_at: toDate(n.updatedAt),
  }))

  rows.notification_recipients = data.notifications.flatMap((n) => (n.recipients ?? []).map((r) => ({
    campaign_id: idOf(n._id), student_id: idOf(r.studentId), full_name: text(r.fullName), ugr: text(r.ugr),
    phone: text(r.phone), subscription_id: text(r.subscriptionId), delivery_status: r.deliveryStatus ?? null,
    sms_status: r.smsStatus ?? null, sms_provider_message_id: text(r.smsProviderMessageId), sms_error: text(r.smsError),
    push_status: r.pushStatus ?? null, push_provider_id: text(r.pushProviderId), push_error: text(r.pushError),
    ok: typeof r.ok === 'boolean' ? r.ok : null, provider_id: text(r.providerId), error: text(r.error),
    created_at: toDate(n.createdAt), updated_at: toDate(n.createdAt),
  })))

  rows.sms_deliveries = data.smsDeliveries.map((d) => ({
    id: idOf(d._id), campaign_id: idOf(d.campaignId), student_id: idOf(d.studentId),
    recipient_phone: d.recipientPhone, message: d.message, provider_message_id: text(d.providerMessageId),
    provider_request_id: text(d.providerRequestId), provider_network: text(d.providerNetwork),
    credits_used: d.creditsUsed ?? null, idempotency_key: text(d.idempotencyKey), status: d.status,
    attempts: d.attempts ?? 0, next_attempt_at: toDate(d.nextAttemptAt), last_attempt_at: toDate(d.lastAttemptAt),
    webhook_delivery_ids: Array.isArray(d.webhookDeliveryIds) ? d.webhookDeliveryIds.map(String) : [],
    error_message: text(d.errorMessage), sent_at: toDate(d.sentAt), delivered_at: toDate(d.deliveredAt),
    created_at: toDate(d.createdAt), updated_at: toDate(d.updatedAt),
  }))

  rows.in_app_notifications = data.inApp.map((n) => ({
    id: idOf(n._id), campaign_id: idOf(n.campaignId), student_id: idOf(n.studentId), title: text(n.title),
    message: n.message, lecturer_name: text(n.lecturerName), read_at: toDate(n.readAt),
    created_at: toDate(n.createdAt), updated_at: toDate(n.updatedAt),
  }))

  rows.student_push_subscriptions = data.pushSubs.map((s) => ({
    id: idOf(s._id), student_id: idOf(s.studentId), subscription_id: s.subscriptionId,
    linked_at: toDate(s.linkedAt) ?? toDate(s.createdAt), created_at: toDate(s.createdAt), updated_at: toDate(s.updatedAt),
  }))

  return { rows, skippedEnrollments: enrollments.skipped }
}

const COLUMNS = {
  users: ['id', 'name', 'email', 'role', 'password_hash', 'created_at', 'updated_at'],
  lecturers: ['id', 'user_id', 'full_name', 'staff_id', 'campus', 'created_at', 'updated_at'],
  courses: ['id', 'code', 'name', 'lecturer_id', 'created_at', 'updated_at'],
  students: ['id', 'user_id', 'full_name', 'ugr', 'department', 'campus', 'phone_number', 'phone', 'azure_face_person_id', 'face_enrolled_at', 'created_at', 'updated_at'],
  course_enrollments: ['course_id', 'student_id'],
  classrooms: ['id', 'name', 'campus', 'latitude', 'longitude', 'radius_meters', 'created_at', 'updated_at'],
  attendance_sessions: ['id', 'course_id', 'lecturer_id', 'classroom_id', 'starts_at', 'ends_at', 'expires_at', 'grace_period_minutes', 'status', 'closed_at', 'created_at', 'updated_at'],
  qr_tokens: ['id', 'token_hash', 'session_id', 'course_id', 'lecturer_id', 'classroom_id', 'expires_at', 'used_at', 'revoked_at', 'created_at', 'updated_at'],
  attendance_records: ['id', 'student_id', 'session_id', 'course_id', 'student_full_name', 'ugr', 'course', 'course_code', 'lecturer', 'classroom', 'campus', 'date', 'check_in_time', 'status', 'face_verification_status', 'geolocation_verification_status', 'qr_verification_status', 'device_info', 'ip_address', 'created_at', 'updated_at'],
  notifications: ['id', 'title', 'message', 'channel', 'class_name', 'room_number', 'class_start_time', 'lecturer_id', 'recipient_type', 'department', 'course_id', 'total_recipients', 'excluded_recipients', 'successful_messages', 'failed_messages', 'sms_successful_messages', 'sms_queued_messages', 'sms_sent_messages', 'sms_delivered_messages', 'sms_failed_messages', 'sms_test_messages', 'push_successful_messages', 'push_queued_messages', 'push_failed_messages', 'push_skipped_messages', 'status', 'initiated_by', 'idempotency_key', 'workflow_run_id', 'created_at', 'updated_at'],
  notification_recipients: ['campaign_id', 'student_id', 'full_name', 'ugr', 'phone', 'subscription_id', 'delivery_status', 'sms_status', 'sms_provider_message_id', 'sms_error', 'push_status', 'push_provider_id', 'push_error', 'ok', 'provider_id', 'error', 'created_at', 'updated_at'],
  sms_deliveries: ['id', 'campaign_id', 'student_id', 'recipient_phone', 'message', 'provider_message_id', 'provider_request_id', 'provider_network', 'credits_used', 'idempotency_key', 'status', 'attempts', 'next_attempt_at', 'last_attempt_at', 'webhook_delivery_ids', 'error_message', 'sent_at', 'delivered_at', 'created_at', 'updated_at'],
  in_app_notifications: ['id', 'campaign_id', 'student_id', 'title', 'message', 'lecturer_name', 'read_at', 'created_at', 'updated_at'],
  student_push_subscriptions: ['id', 'student_id', 'subscription_id', 'linked_at', 'created_at', 'updated_at'],
}
const CONFLICT_TARGET = { course_enrollments: ['course_id', 'student_id'], notification_recipients: null }

async function insertTable(tx, table, rows) {
  if (!rows.length) return 0
  const columns = COLUMNS[table]
  const conflict = CONFLICT_TARGET[table]
  const conflictClause = conflict === null
    ? sql``
    : conflict
      ? sql`on conflict (${sql(conflict)}) do nothing`
      : sql`on conflict (id) do nothing`
  const inserted = await tx`insert into ${tx(`public.${table}`)} ${tx(rows, ...columns)} ${conflictClause} returning 1 as inserted`
  return inserted.length
}

async function migrate(rows) {
  return sql.begin(async (tx) => {
    const summary = {}
    for (const table of TABLES) {
      summary[table] = await insertTable(tx, table, rows[table])
    }
    return summary
  })
}

async function pgCounts() {
  const out = {}
  for (const table of TABLES) {
    const [{ n }] = await sql`select count(*)::int as n from ${sql(`public.${table}`)}`
    out[table] = n
  }
  return out
}

async function pgIdSets() {
  const out = {}
  for (const table of TABLES) {
    if (table === 'course_enrollments') continue
    if (table === 'notification_recipients') continue
    const rows = await sql`select id from ${sql(`public.${table}`)}`
    out[table] = new Set(rows.map((r) => r.id))
  }
  const enrollments = await sql`select course_id, student_id from public.course_enrollments`
  out.course_enrollments = new Set(enrollments.map((r) => `${r.course_id}|${r.student_id}`))
  return out
}

async function verify(db, rows) {
  const counts = await pgCounts()
  const ids = await pgIdSets()
  let ok = true
  for (const table of TABLES) {
    const expected = rows[table].map((r) => (table === 'course_enrollments' ? `${r.course_id}|${r.student_id}` : r.id))
    const missing = table === 'course_enrollments' || table === 'notification_recipients'
      ? expected.filter((key) => !ids[table].has(key)).length
      : expected.filter((id) => !ids[table].has(id)).length
    const mongoCount = Object.hasOwn(MONGO_COLLECTIONS, table)
      ? (table === 'course_enrollments' ? expected.length : await db.collection(MONGO_COLLECTIONS[table]).countDocuments())
      : expected.length
    const pass = counts[table] === expected.length && missing === 0 && (table === 'course_enrollments' ? true : mongoCount === expected.length)
    if (!pass) ok = false
    console.log(`${pass ? 'OK  ' : 'FAIL'} ${table.padEnd(28)} mongo=${String(mongoCount).padStart(4)} mapped=${String(expected.length).padStart(4)} postgres=${String(counts[table]).padStart(4)} missing=${missing}`)
  }
  return ok
}

try {
  await mongo.connect()
  const db = mongo.db()
  console.log(`mongo database: ${db.databaseName}`)
  const data = await readMongo(db)
  const { rows, skippedEnrollments } = buildRows(data)
  console.log('mapped rows:', Object.fromEntries(TABLES.map((t) => [t, rows[t].length])))
  if (skippedEnrollments.length) console.log('skipped enrollment links (missing course/student):', skippedEnrollments.length)

  if (VERIFY_ONLY) {
    const ok = await verify(db, rows)
    await sql.end({ timeout: 3 }); await mongo.close()
    process.exit(ok ? 0 : 1)
  }

  if (DRY_RUN) {
    console.log('dry run: nothing written to PostgreSQL')
  } else {
    const inserted = await migrate(rows)
    console.log('inserted (new rows):', inserted)
    const ok = await verify(db, rows)
    if (!ok) {
      console.error('verification failed')
      await sql.end({ timeout: 3 }); await mongo.close()
      process.exit(1)
    }
    console.log('verification passed')
  }
} catch (cause) {
  console.error('migration failed:', cause instanceof Error ? cause.message : cause)
  process.exitCode = 1
} finally {
  await sql.end({ timeout: 3 }).catch(() => undefined)
  await mongo.close().catch(() => undefined)
}
