import { AttendanceSession, Classroom, Course, Lecturer } from '@/lib/models'
import { ensureRequiredCourses } from '@/lib/course-initialization'
import { ensureDefaultLecturers } from '@/lib/lecturer-initialization'
import { ensureCourseAssignments } from '@/lib/course-assignments'
import { createQr, createSessionSchema, error, json, lecturerId, requireDb } from '@/lib/attendance-api'
import { PublicUrlConfigurationError, attendanceUrl } from '@/lib/public-url'
import mongoose from 'mongoose'

function validId(value: string) { return mongoose.Types.ObjectId.isValid(value) }

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: unknown
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const parsed = createSessionSchema.safeParse(body)
  if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid request')
  const input = parsed.data
  if (lecturerId(request) && lecturerId(request) !== input.lecturerId) return error('You are not authorized to create a session for this lecturer.', 403)
  if (!validId(input.courseId)) return error('Course identifier is not a valid database identifier.')
  if (!validId(input.lecturerId)) return error('Lecturer identifier is not a valid database identifier.')
  if (!validId(input.classroomId)) return error('Classroom identifier is not a valid database identifier.')
  const [course, lecturer, classroom] = await Promise.all([Course.findById(input.courseId).lean(), Lecturer.findById(input.lecturerId).lean(), Classroom.findById(input.classroomId).lean()])
  if (!course) return error(`Course not found for identifier ${input.courseId}.`, 404)
  if (/^(CS)?301$/i.test(String(course.code ?? '').trim()) || /^data structures?$/i.test(String(course.name ?? '').trim())) return error('Data Structures is a historical course and cannot receive new attendance sessions.', 410)
  if (!lecturer) return error(`Lecturer not found for identifier ${input.lecturerId}.`, 404)
  if (!classroom) return error(`Classroom not found for identifier ${input.classroomId}.`, 404)
  if (String(course.lecturerId) !== String(lecturer._id)) return error('This lecturer is not assigned to the selected course. An administrator must assign the lecturer before starting a session.', 403)
  let publicUrl: string
  try {
    publicUrl = attendanceUrl('validation-token', request)
  } catch (cause) {
    const message = cause instanceof PublicUrlConfigurationError ? cause.message : 'APP_URL is invalid.'
    return error(`The production attendance URL is not configured. ${message} Set APP_URL to the public HTTPS domain.`, 503)
  }
  let session: any
  try {
    const startsAt = new Date()
    const endsAt = new Date(startsAt.getTime() + input.durationMinutes * 60_000)
    const expiresAt = new Date(endsAt)
    session = await AttendanceSession.create({
      courseId: input.courseId,
      lecturerId: input.lecturerId,
      classroomId: input.classroomId,
      startsAt,
      endsAt,
      expiresAt,
      gracePeriodMinutes: input.gracePeriodMinutes,
      status: 'OPEN',
    })
    const savedSession = await AttendanceSession.findOne({ _id: session._id, status: 'OPEN' }).lean()
    if (!savedSession) throw new Error('The attendance session could not be verified after saving.')
    const token = await createQr(savedSession)
    return json({ session: savedSession, token, url: attendanceUrl(token, request), expiresAt: savedSession.expiresAt, publicUrl }, 201)
  } catch (cause) {
    if (session?._id) {
      await AttendanceSession.deleteOne({ _id: session._id, status: 'OPEN' }).catch(() => undefined)
    }
    console.error('[attendance] session creation failed', cause instanceof Error ? cause.message : cause)
    return error('The attendance session and QR code could not be created.', 500)
  }
}

export async function GET() {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    await ensureDefaultLecturers()
    await ensureRequiredCourses()
    await ensureCourseAssignments()
    const [sessions, courses, lecturers, classrooms] = await Promise.all([
      AttendanceSession.find({ status: 'OPEN' }).sort({ startsAt: 1 }).limit(50).lean(),
      Course.find().select('_id code name lecturerId').sort({ code: 1 }).lean(),
      Lecturer.find().select('_id fullName staffId').sort({ fullName: 1 }).lean(),
      Classroom.find().select('_id name campus').sort({ name: 1 }).lean(),
    ])
      const visibleCourses = courses.filter((course: any) => {
        const code = String(course.code ?? '').trim()
        const name = String(course.name ?? '').trim()
        const isLegacyDataStructures = /^(CS)?301$/i.test(code) || /^data structures?$/i.test(name)
        return !isLegacyDataStructures
      })
      const uniqueLecturers = lecturers.filter((lecturer: any, index: number, all: any[]) => all.findIndex((candidate) => String(candidate.fullName).trim().toLowerCase() === String(lecturer.fullName).trim().toLowerCase()) === index)
      const options = {
        courses: visibleCourses.map((course: any) => ({ ...course, _id: String(course._id), lecturerId: course.lecturerId ? String(course.lecturerId) : undefined })),
        lecturers: uniqueLecturers.map((lecturer: any) => ({ ...lecturer, _id: String(lecturer._id) })),
        classrooms: classrooms.map((classroom: any) => ({ ...classroom, _id: String(classroom._id) })),
      }
      const counts = { courses: options.courses.length, lecturers: options.lecturers.length, classrooms: options.classrooms.length }
    console.info('[attendance] loaded session options', { database: mongoose.connection.name, collections: { courses: Course.collection.name, lecturers: Lecturer.collection.name, classrooms: Classroom.collection.name }, counts })
    return json({ sessions, options, counts })
  } catch (cause) {
    console.error('[attendance] failed to load session options', cause instanceof Error ? cause.message : cause)
    return error('Course, lecturer, and classroom options could not be loaded from MongoDB.', 503)
  }
}

export const dynamic = 'force-dynamic'
export const runtime = 'nodejs'
