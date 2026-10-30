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

export const MONGODB_DB_NAME = process.env.MONGODB_DB_NAME?.trim() || 'attendance_system'

// dbName is set explicitly because Atlas connection strings usually omit the
// database path, in which case the driver silently falls back to "test".
// bufferCommands is off so queries fail fast with a real error instead of
// hanging until the function times out when the cluster is unreachable.
// minPoolSize 0 + maxIdleTimeMS let idle serverless instances release sockets,
// which keeps Atlas under its connection limit as Vercel scales out.
const MONGODB_CONNECT_OPTIONS = {
  dbName: MONGODB_DB_NAME,
  bufferCommands: false,
  serverSelectionTimeoutMS: 5_000,
  connectTimeoutMS: 10_000,
  socketTimeoutMS: 30_000,
  maxPoolSize: 10,
  minPoolSize: 0,
  maxIdleTimeMS: 30_000,
  retryWrites: true,
  retryReads: true,
  appName: 'attendance-system',
}

const CONNECT_MAX_ATTEMPTS = 3
const CONNECT_RETRY_BASE_MS = 300

// Reject query filters on fields that are not in the schema instead of
// silently matching everything.
mongoose.set('strictQuery', true)

export type MongoFailureKind = 'missing_configuration' | 'invalid_uri' | 'auth_failed' | 'not_authorized' | 'dns_failed' | 'network_blocked' | 'invalid_input' | 'unknown'

const TRANSIENT_KINDS: ReadonlySet<MongoFailureKind> = new Set(['network_blocked', 'dns_failed'])
export const isTransientMongoFailure = (kind: MongoFailureKind) => TRANSIENT_KINDS.has(kind)

const READY_STATES = ['disconnected', 'connected', 'connecting', 'disconnecting'] as const
export const connectionState = () => READY_STATES[mongoose.connection.readyState] ?? 'unknown'

export function redactMongoHost(uri: string | undefined) {
  if (!uri) return 'unset'
  try { return new URL(uri.trim()).hostname || 'unparseable' } catch { return 'unparseable' }
}

export class MongoConfigError extends Error {
  constructor(public kind: MongoFailureKind, message: string) { super(message); this.name = 'MongoConfigError' }
}

export function getMongoConfigError(): MongoConfigError | null {
  const uri = process.env.MONGODB_URI?.trim()
  if (!uri) return new MongoConfigError('missing_configuration', 'MONGODB_URI is not set in the server environment.')
  if (!/^mongodb(\+srv)?:\/\//.test(uri)) return new MongoConfigError('invalid_uri', 'MONGODB_URI must start with mongodb+srv:// or mongodb://.')
  if (/<[^>]*password[^>]*>/i.test(uri)) return new MongoConfigError('invalid_uri', 'MONGODB_URI still contains the <db_password> placeholder. Replace it with the real database user password.')
  return null
}

export function describeMongoError(cause: unknown): { kind: MongoFailureKind; message: string } {
  if (cause instanceof MongoConfigError) return { kind: cause.kind, message: cause.message }
  const err = cause as { name?: string; code?: number; codeName?: string; message?: string } | undefined
  if (err?.name === 'CastError') return { kind: 'invalid_input', message: 'One of the supplied identifiers or values has an invalid format.' }
  if (err?.name === 'ValidationError') return { kind: 'invalid_input', message: 'The submitted data failed validation.' }
  if (err?.name === 'StrictModeError') return { kind: 'invalid_input', message: 'The request referenced an unknown field.' }
  const text = `${err?.name ?? ''} ${err?.codeName ?? ''} ${err?.message ?? ''}`
  if (err?.name === 'MongoParseError' || /unescaped|URI must|Invalid scheme|malformed/i.test(text)) return { kind: 'invalid_uri', message: 'MONGODB_URI is malformed. URL-encode special characters in the password (for example @ becomes %40, # becomes %23).' }
  if (err?.code === 18 || err?.code === 8000 || /bad auth|Authentication failed|AuthenticationFailed/i.test(text)) return { kind: 'auth_failed', message: 'MongoDB rejected the username or password. Verify the database user in Atlas → Database Access and the password in MONGODB_URI.' }
  if (err?.code === 13 || /not authorized|Unauthorized/i.test(text)) return { kind: 'not_authorized', message: `The database user lacks permission on "${MONGODB_DB_NAME}". Grant it readWrite in Atlas → Database Access.` }
  if (/ENOTFOUND|querySrv|EREFUSED|getaddrinfo/i.test(text)) return { kind: 'dns_failed', message: 'The MongoDB cluster hostname could not be resolved. Check the hostname in MONGODB_URI.' }
  if (err?.name === 'MongoServerSelectionError' || /ETIMEDOUT|ECONNREFUSED|Server selection timed out|whitelist|allowlist/i.test(text) || /\bIP\b/.test(text)) return { kind: 'network_blocked', message: 'Could not reach the MongoDB cluster. In Atlas → Network Access, allow 0.0.0.0/0 so Vercel servers can connect.' }
  return { kind: 'unknown', message: 'MongoDB request failed.' }
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

// Listeners are attached once per process; the global flag survives Next.js
// dev hot reloads, which would otherwise stack duplicate listeners.
function registerConnectionListeners() {
  if (globalThis.__attendanceMongoListeners) return
  globalThis.__attendanceMongoListeners = true
  const connection = mongoose.connection
  connection.on('connected', () => console.info('[mongodb] connected', { host: connection.host, database: connection.name }))
  connection.on('reconnected', () => console.info('[mongodb] reconnected', { host: connection.host }))
  connection.on('disconnected', () => {
    console.warn('[mongodb] disconnected; the next request will reconnect')
    globalThis.__attendanceMongo = undefined
  })
  connection.on('error', (cause) => console.error('[mongodb] connection error:', describeMongoError(cause).kind, cause instanceof Error ? cause.name : ''))
}

async function openConnection(uri: string) {
  let lastError: unknown
  for (let attempt = 1; attempt <= CONNECT_MAX_ATTEMPTS; attempt++) {
    const started = Date.now()
    try {
      const instance = await mongoose.connect(uri, MONGODB_CONNECT_OPTIONS)
      try {
        const { attachDatabasePool } = await import('@vercel/functions')
        attachDatabasePool(instance.connection.getClient())
      } catch (cause) {
        console.warn('[mongodb] could not attach pool to Vercel lifecycle:', cause instanceof Error ? cause.message : cause)
      }
      console.info('[mongodb] connection established', { attempt, latencyMs: Date.now() - started, host: redactMongoHost(uri), database: MONGODB_DB_NAME })
      return instance
    } catch (cause) {
      lastError = cause
      const { kind } = describeMongoError(cause)
      console.error('[mongodb] connect attempt failed', { attempt, maxAttempts: CONNECT_MAX_ATTEMPTS, kind, error: cause instanceof Error ? cause.name : 'unknown', host: redactMongoHost(uri) })
      await mongoose.disconnect().catch(() => undefined)
      if (!isTransientMongoFailure(kind) || attempt === CONNECT_MAX_ATTEMPTS) break
      await sleep(CONNECT_RETRY_BASE_MS * 3 ** (attempt - 1))
    }
  }
  throw lastError
}

/**
 * Returns the shared Mongoose connection, creating it at most once per
 * serverless instance. Concurrent callers await the same in-flight promise,
 * so a burst of requests never opens duplicate pools.
 */
export async function connectDb() {
  const configError = getMongoConfigError()
  if (configError) throw configError
  if (mongoose.connection.readyState === 1) return mongoose.connection

  // A previously resolved promise is useless once the driver has dropped the
  // connection, so only reuse it while it is still connecting.
  if (globalThis.__attendanceMongo && mongoose.connection.readyState !== 2) globalThis.__attendanceMongo = undefined

  registerConnectionListeners()
  globalThis.__attendanceMongo ??= openConnection(process.env.MONGODB_URI!.trim())
  try {
    await globalThis.__attendanceMongo
  } catch (cause) {
    globalThis.__attendanceMongo = undefined
    throw cause
  }
  return mongoose.connection
}

declare global {
  var __attendanceMongo: Promise<typeof mongoose> | undefined
  var __attendanceMongoListeners: boolean | undefined
}
