import { Student, User, Course } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'
import mongoose from 'mongoose'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const text = (value: unknown) => typeof value === 'string' ? value.trim() : ''
const id = (value: unknown) => typeof value === 'string' && mongoose.Types.ObjectId.isValid(value) ? value : null

export async function GET() {
  const authorization = await requireRole(['ADMIN', 'LECTURER'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  try { return json({ records: await Student.find().select('_id fullName ugr department campus userId registeredCourses registeredCourseIds').sort({ fullName: 1 }).lean() }) }
  catch { return error('Students could not be loaded from MongoDB.', 503) }
}

export async function PUT(request: Request) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const studentId = id(body.studentId ?? body.id), courseId = id(body.courseId)
  if (!studentId || !courseId) return error('A valid student and course are required.')
  try {
    const [student, course] = await Promise.all([Student.findById(studentId).select('_id fullName ugr').lean(), Course.findById(courseId).select('_id code name studentIds').lean()])
    if (!student) return error('Student was not found.', 404)
    if (!course) return error('Course was not found.', 404)
    await Promise.all([
      Course.updateOne({ _id: course._id }, { $addToSet: { studentIds: student._id } }),
      Student.updateOne({ _id: student._id }, { $addToSet: { registeredCourseIds: course._id, registeredCourses: course.name } }),
    ])
    return json({ enrolled: true, student, course: { _id: course._id, code: course.code, name: course.name } })
  } catch { return error('The student could not be enrolled in MongoDB.', 500) }
}

export async function POST(request: Request) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const fullName = text(body.fullName), ugr = text(body.ugr).toUpperCase(), department = text(body.department), campus = text(body.campus), courseId = id(body.courseId)
  if (!fullName || !ugr || !campus) return error('Full name, UGR, and campus are required.')
  try {
    if (await Student.exists({ ugr })) return error('A student with this UGR already exists.', 409)
    if (courseId && !await Course.exists({ _id: courseId })) return error('Selected course was not found.', 404)
    const user = await User.create({ name: fullName, email: `${ugr.toLowerCase()}@attendly.local`, role: 'STUDENT' })
    const course = courseId ? await Course.findById(courseId).select('_id name').lean() : null
    const student = await Student.create({ userId: user._id, fullName, ugr, department, campus, registeredCourses: course ? [course.name] : [], registeredCourseIds: course ? [course._id] : [] })
    if (course) await Course.findByIdAndUpdate(course._id, { $addToSet: { studentIds: student._id } })
    return json({ record: student, enrolledCourseId: courseId }, 201)
  } catch (cause: any) {
    if (cause?.code === 11000) return error('A student or user with this UGR already exists.', 409)
    return error('The student could not be saved to MongoDB.', 500)
  }
}
