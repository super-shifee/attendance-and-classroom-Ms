import mongoose, { Schema, type Model } from 'mongoose'

const base = { timestamps: true }
const userSchema = new Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true }, role: { type: String, enum: ['STUDENT','LECTURER','ADMIN'], required: true }, passwordHash: String, failedLoginAttempts: { type: Number, default: 0 }, lockedUntil: Date }, base)
const studentSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: false, unique: true, sparse: true }, fullName: { type: String, required: true }, ugr: { type: String, required: true, unique: true, uppercase: true }, department: { type: String, default: 'Computer Science' }, campus: { type: String, required: true, default: 'AU Woliso Campus' }, phoneNumber: { type: String, trim: true }, phone: { type: String, trim: true }, registeredCourses: { type: [String], default: [] }, registeredCourseIds: [{ type: Schema.Types.ObjectId, ref: 'Course' }], azureFacePersonId: { type: String, select: false }, faceEnrolledAt: Date }, base)
const lecturerSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, fullName: { type: String, required: true }, staffId: { type: String, required: true, unique: true }, campus: { type: String, required: true } }, base)
const courseSchema = new Schema({ code: { type: String, required: true, uppercase: true, unique: true }, name: { type: String, required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, studentIds: [{ type: Schema.Types.ObjectId, ref: 'Student' }] }, base)
const classroomSchema = new Schema({ name: { type: String, required: true }, campus: { type: String, required: true }, latitude: { type: Number, required: true }, longitude: { type: Number, required: true }, radiusMeters: { type: Number, default: 100, min: 10 } }, base)
const sessionSchema = new Schema({ courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, startsAt: { type: Date, required: true }, endsAt: { type: Date, required: true }, expiresAt: { type: Date, required: true }, gracePeriodMinutes: { type: Number, default: 10, min: 0 }, status: { type: String, enum: ['OPEN','CLOSED'], default: 'OPEN' }, closedAt: Date }, base)
const qrTokenSchema = new Schema({ tokenHash: { type: String, required: true, unique: true }, sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true }, courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, expiresAt: { type: Date, required: true }, usedAt: Date, revokedAt: Date }, base)
const notificationSchema = new Schema({
  title: { type: String, default: '' },
  message: { type: String, required: true },
  channel: { type: String, enum: ['SMS', 'PUSH', 'BOTH'], default: 'SMS' },
  className: String,
  roomNumber: String,
  classStartTime: String,
  lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer' },
  recipientType: { type: String, enum: ['all', 'department', 'course', 'individual', 'selected'], required: true },
  department: String,
  courseId: { type: Schema.Types.ObjectId, ref: 'Course' },
  totalRecipients: { type: Number, required: true },
  excludedRecipients: { type: Number, default: 0 },
  successfulMessages: { type: Number, default: 0 },
  failedMessages: { type: Number, default: 0 },
  smsSuccessfulMessages: { type: Number, default: 0 },
  smsQueuedMessages: { type: Number, default: 0 },
  smsSentMessages: { type: Number, default: 0 },
  smsDeliveredMessages: { type: Number, default: 0 },
  smsFailedMessages: { type: Number, default: 0 },
  smsTestMessages: { type: Number, default: 0 },
  pushSuccessfulMessages: { type: Number, default: 0 },
  pushQueuedMessages: { type: Number, default: 0 },
  pushSentMessages: { type: Number, default: 0 },
  pushDeliveredMessages: { type: Number, default: 0 },
  pushFailedMessages: { type: Number, default: 0 },
  pushSkippedMessages: { type: Number, default: 0 },
  status: { type: String, enum: ['PENDING', 'QUEUED', 'SENDING', 'SENT', 'DELIVERED', 'TEST_PASSED', 'SUBMITTED', 'PARTIAL', 'FAILED'], required: true },
  initiatedBy: { type: String, required: true },
  idempotencyKey: String,
  workflowRunId: String,
  recipients: [{
    studentId: Schema.Types.ObjectId,
    fullName: String,
    ugr: String,
    phone: String,
    externalId: String,
    deliveryStatus: { type: String, enum: ['ACCEPTED', 'PENDING', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'NO_SUBSCRIPTION', 'TEST_PASSED'] },
    smsStatus: { type: String, enum: ['PENDING', 'SENDING', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'TEST_PASSED'] },
    smsProviderMessageId: String,
    smsError: String,
    pushStatus: { type: String, enum: ['PENDING', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'NO_SUBSCRIPTION'] },
    pushProviderId: String,
    pushError: String,
    ok: Boolean,
    providerId: String,
    error: String,
  }],
}, base)
notificationSchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true, name: 'notification_idempotency_unique' })
const studentPushSubscriptionSchema = new Schema({ studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true }, externalId: { type: String, required: true }, subscriptionId: { type: String, required: true, unique: true }, active: { type: Boolean, default: true }, linkedAt: { type: Date, default: Date.now } }, base)
studentPushSubscriptionSchema.index({ studentId: 1 }, { unique: true, name: 'push_subscription_student_unique' })
const smsDeliverySchema = new Schema({
  campaignId: { type: Schema.Types.ObjectId, ref: 'Notification', required: true, index: true },
  studentId: { type: Schema.Types.ObjectId, ref: 'Student' },
  recipientPhone: { type: String, required: true },
  message: { type: String, required: true },
  providerMessageId: String,
  providerRequestId: String,
  providerNetwork: String,
  creditsUsed: Number,
  idempotencyKey: String,
  status: { type: String, enum: ['ACCEPTED', 'PENDING', 'SENDING', 'QUEUED', 'SENT', 'DELIVERED', 'FAILED', 'SKIPPED', 'TEST_PASSED'], required: true },
  attempts: { type: Number, default: 0 },
  nextAttemptAt: Date,
  lastAttemptAt: Date,
  webhookDeliveryIds: { type: [String], default: [] },
  errorMessage: String,
  sentAt: Date,
  deliveredAt: Date,
}, base)
smsDeliverySchema.index({ idempotencyKey: 1 }, { unique: true, sparse: true, name: 'sms_delivery_idempotency_unique' })
smsDeliverySchema.index({ status: 1, nextAttemptAt: 1 }, { name: 'sms_delivery_queue_status' })
const inAppNotificationSchema = new Schema({ campaignId: { type: Schema.Types.ObjectId, ref: 'Notification', required: true, index: true }, studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true, index: true }, title: String, message: { type: String, required: true }, lecturerName: String, readAt: Date }, base)
const attendanceSchema = new Schema({ studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true }, sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true }, courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, studentFullName: { type: String, required: true }, ugr: { type: String, required: true }, course: { type: String, required: true }, courseCode: { type: String, required: true }, lecturer: { type: String, required: true }, classroom: { type: String, required: true }, campus: { type: String, required: true }, date: { type: Date, required: true }, checkInTime: { type: Date, required: true }, status: { type: String, enum: ['PRESENT','LATE','ABSENT','EXCUSED'], required: true }, faceVerificationStatus: { type: String, enum: ['VERIFIED','NOT_VERIFIED','PENDING'], default: 'NOT_VERIFIED' }, geolocationVerificationStatus: { type: String, enum: ['VERIFIED','FAILED'], required: true }, qrVerificationStatus: { type: String, enum: ['VERIFIED','FAILED'], required: true }, deviceInfo: String, ipAddress: String }, base)
attendanceSchema.index({ studentId: 1, sessionId: 1 }, { unique: true, name: 'attendance_student_session_unique' })
attendanceSchema.index({ sessionId: 1, checkInTime: -1 }, { name: 'attendance_session_time' })
attendanceSchema.index({ courseId: 1, date: -1 }, { name: 'attendance_course_date' })
export const User = (mongoose.models.User || mongoose.model('User', userSchema)) as Model<any>
export const Student = (mongoose.models.Student || mongoose.model('Student', studentSchema)) as Model<any>
export const Lecturer = (mongoose.models.Lecturer || mongoose.model('Lecturer', lecturerSchema)) as Model<any>
export const Course = (mongoose.models.Course || mongoose.model('Course', courseSchema)) as Model<any>
export const Classroom = (mongoose.models.Classroom || mongoose.model('Classroom', classroomSchema)) as Model<any>
export const AttendanceSession = (mongoose.models.AttendanceSession || mongoose.model('AttendanceSession', sessionSchema)) as Model<any>
export const QrToken = (mongoose.models.QrToken || mongoose.model('QrToken', qrTokenSchema)) as Model<any>
export const AttendanceRecord = (mongoose.models.AttendanceRecord || mongoose.model('AttendanceRecord', attendanceSchema)) as Model<any>
export const Notification = (mongoose.models.Notification || mongoose.model('Notification', notificationSchema)) as Model<any>
export const SmsDelivery = (mongoose.models.SmsDelivery || mongoose.model('SmsDelivery', smsDeliverySchema)) as Model<any>
export const InAppNotification = (mongoose.models.InAppNotification || mongoose.model('InAppNotification', inAppNotificationSchema)) as Model<any>
const signInRateLimitSchema = new Schema({ key: { type: String, required: true, unique: true }, count: { type: Number, default: 0 }, expiresAt: { type: Date, required: true } }, base)
signInRateLimitSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0, name: 'sign_in_rate_limit_ttl' })
export const StudentPushSubscription = (mongoose.models.StudentPushSubscription || mongoose.model('StudentPushSubscription', studentPushSubscriptionSchema)) as Model<any>
export const SignInRateLimit = (mongoose.models.SignInRateLimit || mongoose.model('SignInRateLimit', signInRateLimitSchema)) as Model<any>
export const models = { User, Student, Lecturer, Course, Classroom, AttendanceSession, QrToken, AttendanceRecord, Notification, SmsDelivery, InAppNotification, StudentPushSubscription }

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'

const MONGODB_CONNECT_OPTIONS = {
  bufferCommands: false,
  serverSelectionTimeoutMS: 8_000,
  connectTimeoutMS: 8_000,
  maxPoolSize: 10,
}

export function getMongoConfigError() {
  return process.env.MONGODB_URI?.trim() ? null : new Error('MONGODB_URI is not configured')
}

export async function connectDb() {
  const configError = getMongoConfigError()
  if (configError) throw configError
  if (mongoose.connection.readyState === 1) return mongoose.connection
  if (mongoose.connection.readyState === 0) globalThis.__attendanceMongo = undefined
  if (mongoose.connection.readyState === 2 && globalThis.__attendanceMongo) {
    await globalThis.__attendanceMongo
    return mongoose.connection
  }
  globalThis.__attendanceMongo ??= mongoose.connect(process.env.MONGODB_URI!.trim(), MONGODB_CONNECT_OPTIONS).catch((cause) => {
    globalThis.__attendanceMongo = undefined
    throw cause
  })
  await globalThis.__attendanceMongo
  return mongoose.connection
}

declare global { var __attendanceMongo: Promise<typeof mongoose> | undefined }
