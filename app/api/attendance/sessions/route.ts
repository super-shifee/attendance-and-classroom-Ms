import { AttendanceSession, Classroom, Course, Lecturer } from '@/lib/models'
import { createSessionSchema, error, json, lecturerId, requireDb } from '@/lib/attendance-api'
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
  if (!lecturer) return error(`Lecturer not found for identifier ${input.lecturerId}.`, 404)
  if (!classroom) return error(`Classroom not found for identifier ${input.classroomId}.`, 404)
  if (String(course.lecturerId) !== String(lecturer._id)) return error('This lecturer is not assigned to the selected course.', 403)
  try { const session = await AttendanceSession.create(input); return json({ session }, 201) } catch { return error('The attendance session could not be saved.', 500) }
}

export async function GET() {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try {
    const [sessions, courses, lecturers, classrooms] = await Promise.all([
      AttendanceSession.find({ status: 'OPEN' }).sort({ startsAt: 1 }).limit(50).lean(),
      Course.find().select('_id code name lecturerId').sort({ code: 1 }).lean(),
      Lecturer.find().select('_id fullName staffId').sort({ fullName: 1 }).lean(),
      Classroom.find().select('_id name campus').sort({ name: 1 }).lean(),
    ])
      const options = {
        courses: courses.map((course: any) => ({ ...course, _id: String(course._id), lecturerId: course.lecturerId ? String(course.lecturerId) : undefined })),
        lecturers: lecturers.map((lecturer: any) => ({ ...lecturer, _id: String(lecturer._id) })),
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
