import mongoose, { Schema, type Model } from 'mongoose'

const base = { timestamps: true }
const userSchema = new Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true }, role: { type: String, enum: ['STUDENT','LECTURER','ADMIN'], required: true }, passwordHash: String }, base)
const studentSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: false, unique: true, sparse: true }, fullName: { type: String, required: true }, ugr: { type: String, required: true, unique: true, uppercase: true }, department: { type: String, default: 'Computer Science' }, campus: { type: String, required: true, default: 'AU Woliso Campus' }, phoneNumber: { type: String, trim: true }, phone: { type: String, trim: true }, registeredCourses: { type: [String], default: [] }, azureFacePersonId: { type: String, select: false }, faceEnrolledAt: Date }, base)
const lecturerSchema = new Schema({ userId: { type: Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, fullName: { type: String, required: true }, staffId: { type: String, required: true, unique: true }, campus: { type: String, required: true } }, base)
const courseSchema = new Schema({ code: { type: String, required: true, uppercase: true, unique: true }, name: { type: String, required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, studentIds: [{ type: Schema.Types.ObjectId, ref: 'Student' }] }, base)
const classroomSchema = new Schema({ name: { type: String, required: true }, campus: { type: String, required: true }, latitude: { type: Number, required: true }, longitude: { type: Number, required: true }, radiusMeters: { type: Number, default: 100, min: 10 } }, base)
const sessionSchema = new Schema({ courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, startsAt: { type: Date, required: true }, endsAt: { type: Date, required: true }, expiresAt: { type: Date, required: true }, gracePeriodMinutes: { type: Number, default: 10, min: 0 }, status: { type: String, enum: ['OPEN','CLOSED'], default: 'OPEN' }, closedAt: Date }, base)
const qrTokenSchema = new Schema({ tokenHash: { type: String, required: true, unique: true }, sessionId: { type: Schema.Types.ObjectId, ref: 'AttendanceSession', required: true }, courseId: { type: Schema.Types.ObjectId, ref: 'Course', required: true }, lecturerId: { type: Schema.Types.ObjectId, ref: 'Lecturer', required: true }, classroomId: { type: Schema.Types.ObjectId, ref: 'Classroom', required: true }, expiresAt: { type: Date, required: true }, usedAt: Date, revokedAt: Date }, base)
const notificationSchema = new Schema({ title: { type: String, default: '' }, message: { type: String, required: true }, recipientType: { type: String, enum: ['all', 'course', 'selected'], required: true }, totalRecipients: { type: Number, required: true }, excludedRecipients: { type: Number, default: 0 }, successfulMessages: { type: Number, default: 0 }, failedMessages: { type: Number, default: 0 }, status: { type: String, enum: ['SUBMITTED','PARTIAL','FAILED'], required: true }, initiatedBy: { type: String, required: true }, recipients: [{ studentId: Schema.Types.ObjectId, phone: String, ok: Boolean, providerId: String, error: String }] }, base)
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
export const models = { User, Student, Lecturer, Course, Classroom, AttendanceSession, QrToken, AttendanceRecord, Notification }

export type AttendanceStatus = 'PRESENT' | 'LATE' | 'ABSENT' | 'EXCUSED'

const MONGODB_CONNECT_OPTIONS = {
  bufferCommands: false,
  serverSelectionTimeoutMS: 8_000,
  connectTimeoutMS: 8_000,
  maxPoolSize: 10,
}

export type MongoConfigIssue = 'MISSING' | 'INVALID_SCHEME' | 'PLACEHOLDER'

export class MongoConfigError extends Error {
  constructor(public readonly issue: MongoConfigIssue, message: string) {
    super(message)
    this.name = 'MongoConfigError'
  }
}

export function getMongoConfigError(): MongoConfigError | null {
  const uri = process.env.MONGODB_URI?.trim().replace(/^['"]|['"]$/g, '')
  if (!uri) return new MongoConfigError('MISSING', 'Database is not configured. Add MONGODB_URI (your MongoDB Atlas connection string) to the server environment variables.')
  if (!/^mongodb(\+srv)?:\/\//i.test(uri)) return new MongoConfigError('INVALID_SCHEME', 'MONGODB_URI is invalid. It must start with "mongodb+srv://" or "mongodb://".')
  if (/<[^>]+>/.test(uri)) return new MongoConfigError('PLACEHOLDER', 'MONGODB_URI still contains a placeholder such as <password>. Replace it with your real MongoDB Atlas credentials.')
  return null
}

const mongoUri = () => process.env.MONGODB_URI!.trim().replace(/^['"]|['"]$/g, '')

const DEFAULT_DB_NAME = 'attendance_system'

// Atlas "Connect" strings usually omit the database path, which makes the driver
// silently use the "test" database. Pin an explicit database unless the URI names one.
function resolveDbName(uri: string) {
  const explicit = process.env.MONGODB_DB?.trim()
  if (explicit) return explicit
  const path = uri.replace(/^mongodb(\+srv)?:\/\/[^/]+/i, '').split('?')[0].replace(/^\//, '')
  return path ? decodeURIComponent(path) : DEFAULT_DB_NAME
}

export async function connectDb() {
  const configError = getMongoConfigError()
  if (configError) throw configError
  const connection = mongoose.connection
  if (connection.readyState === 1) return connection
  if (connection.readyState === 2 && globalThis.__attendanceMongo) {
    await globalThis.__attendanceMongo
    return connection
  }
  if (connection.readyState === 3) {
    await new Promise<void>((resolve) => connection.once('disconnected', () => resolve()))
  }
  if (connection.readyState === 0) globalThis.__attendanceMongo = undefined
  const uri = mongoUri()
  globalThis.__attendanceMongo ??= mongoose.connect(uri, { ...MONGODB_CONNECT_OPTIONS, dbName: resolveDbName(uri) }).catch((cause) => {
    globalThis.__attendanceMongo = undefined
    throw cause
  })
  await globalThis.__attendanceMongo
  return mongoose.connection
}

declare global { var __attendanceMongo: Promise<typeof mongoose> | undefined }
