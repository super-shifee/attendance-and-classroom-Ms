import mongoose, { Schema, type Model } from 'mongoose'

const base = { timestamps: true }
const userSchema = new Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true }, role: { type: String, enum: ['STUDENT','LECTURER','ADMIN'], required: true }, passwordHash: String }, base)
const studentSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: false, unique: true, sparse: true }, fullName: { type: String, required: true }, ugr: { type: String, required: true, unique: true, uppercase: true }, department: { type: String, default: 'Computer Science' }, campus: { type: String, required: true, default: 'AU Woliso Campus' }, phoneNumber: { type: String, trim: true }, phone: { type: String, trim: true }, registeredCourses: { type: [String], default: [] }, registeredCourseIds: [{ type: Schema.Types.ObjectId, ref: 'Course' }], azureFacePersonId: { type: String, select: false }, faceEnrolledAt: Date }, base)
const lecturerSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, fullName: { type: String, required: true }, staffId: { type: String, required: true, unique: true }, campus: { type: String, required: true } }, base)
const courseSchema = new Schema({ code: { type: String, required: true, uppercase: true, unique: true }, name: { type: String, required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, studentIds: [{ type: Schema.Types.ObjectId, ref: 'Student' }] }, base)
const classroomSchema = new Schema({ name: { type: String, required: true }, campus: { type: String, required: true }, latitude: { type: Number, required: true }, longitude: { type: Number, required: true }, radiusMeters: { type: Number, default: 100, min: 10 } }, base)
const sessionSchema = new Schema({ courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, startsAt: { type: Date, required: true }, endsAt: { type: Date, required: true }, expiresAt: { type: Date, required: true }, gracePeriodMinutes: { type: Number, default: 10, min: 0 }, status: { type: String, enum: ['OPEN','CLOSED'], default: 'OPEN' }, closedAt: Date }, base)
const qrTokenSchema = new Schema({ tokenHash: { type: String, required: true, unique: true }, sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true }, courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, expiresAt: { type: Date, required: true }, usedAt: Date, revokedAt: Date }, base)
const notificationSchema = new Schema({ title: { type: String, default: '' }, message: { type: String, required: true }, channel: { type: String, enum: ['SMS', 'PUSH'], default: 'SMS' }, className: String, roomNumber: String, classStartTime: String, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer' }, recipientType: { type: String, enum: ['all', 'department', 'course', 'individual', 'selected'], required: true }, department: String, courseId: { type: Schema.Types.ObjectId, ref: 'Course' }, totalRecipients: { type: Number, required: true }, excludedRecipients: { type: Number, default: 0 }, successfulMessages: { type: Number, default: 0 }, failedMessages: { type: Number, default: 0 }, status: { type: String, enum: ['SUBMITTED','PARTIAL','FAILED'], required: true }, initiatedBy: { type: String, required: true }, recipients: [{ studentId: Schema.Types.ObjectId, fullName: String, ugr: String, phone: String, subscriptionId: String, deliveryStatus: { type: String, enum: ['ACCEPTED', 'FAILED', 'SKIPPED', 'NO_SUBSCRIPTION'] }, ok: Boolean, providerId: String, error: String }] }, base)
const studentPushSubscriptionSchema = new Schema({ studentId: { type: Schema.Types.ObjectId, ref: 'Student', required: true }, subscriptionId: { type: String, required: true, unique: true }, linkedAt: { type: Date, default: Date.now } }, base)
studentPushSubscriptionSchema.index({ studentId: 1 }, { unique: true, name: 'push_subscription_student_unique' })
const userSessionSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, index: true }, tokenHash: { type: String, required: true, unique: true }, expiresAt: { type: Date, required: true, index: { expires: 0 } }, createdAt: { type: Date, default: Date.now } }, { versionKey: false })
const broadcastAttemptSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: true }, minuteBucket: { type: String, required: true }, createdAt: { type: Date, default: Date.now }, expiresAt: { type: Date, required: true, index: { expires: 0 } } }, { versionKey: false })
broadcastAttemptSchema.index({ userId: 1, minuteBucket: 1 }, { unique: true, name: 'broadcast_attempt_user_minute_unique' })
const smsDeliverySchema = new Schema({ campaignId: { type: Schema.Types.ObjectId, ref: 'Notification', required: true, index: true }, studentId: { type: Schema.Types.ObjectId, ref: 'Student' }, recipientPhone: { type: String, required: true }, message: { type: String, required: true }, providerMessageId: String, status: { type: String, enum: ['ACCEPTED', 'DELIVERED', 'FAILED', 'SKIPPED'], required: true }, errorMessage: String, sentAt: Date, deliveredAt: Date }, base)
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
export const StudentPushSubscription = (mongoose.models.StudentPushSubscription || mongoose.model('StudentPushSubscription', studentPushSubscriptionSchema)) as Model<any>
export const UserSession = (mongoose.models.UserSession || mongoose.model('UserSession', userSessionSchema)) as Model<any>
export const BroadcastAttempt = (mongoose.models.BroadcastAttempt || mongoose.model('BroadcastAttempt', broadcastAttemptSchema)) as Model<any>
export const models = { User, Student, Lecturer, Course, Classroom, AttendanceSession, QrToken, AttendanceRecord, Notification, SmsDelivery, InAppNotification, StudentPushSubscription, UserSession, BroadcastAttempt }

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
