import { AttendanceSession, Course, Classroom, Lecturer, Student, User } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'
import mongoose from 'mongoose'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Resource = 'courses' | 'lecturers' | 'classrooms' | 'students'
const models = { courses: Course, lecturers: Lecturer, classrooms: Classroom, students: Student } as const

function isResource(value: string): value is Resource { return value in models }
function text(value: unknown) { return typeof value === 'string' ? value.trim() : '' }
function studentFields(body: any) {
  return {
    fullName: text(body.fullName ?? body.full_name ?? body.name),
    ugr: text(body.ugr ?? body.UGR ?? body.studentId).toUpperCase(),
    department: text(body.department ?? body.departmentName) || 'Computer Science',
    campus: text(body.campus ?? body.campusName) || 'AU Woliso Campus',
    phone: text(body.phone ?? body.phoneNumber ?? body.phone_number),
  }
}
function id(value: unknown) { return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value) ? value : null }

export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  const authorization = await requireRole(['ADMIN', 'LECTURER'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  try {
    const query = resource === 'courses' ? Course.find().populate('lecturerId', 'fullName staffId').sort({ code: 1 }) : resource === 'lecturers' ? Lecturer.find().sort({ fullName: 1 }) : resource === 'students' ? Student.find().sort({ fullName: 1 }) : Classroom.find().sort({ name: 1 })
    let records = await query.lean()
    if (resource === 'courses') {
      records = records.filter((record: any) => {
        const legacy = /^(CS)?301$/i.test(String(record.code ?? '').trim()) || /^data structures?$/i.test(String(record.name ?? '').trim())
        return !legacy
      })
    }
    if (resource === 'students') {
      const enrollments = await Course.find({ studentIds: { $exists: true, $ne: [] } }).select('code name studentIds').lean()
      const byStudent = new Map<string, any[]>()
      for (const course of enrollments) for (const studentId of course.studentIds ?? []) { const key = String(studentId); byStudent.set(key, [...(byStudent.get(key) ?? []), { _id: String(course._id), code: course.code, name: course.name }]) }
      return json({ records: records.map((record: any) => ({ ...record, _id: String(record._id), userId: String(record.userId), courses: byStudent.get(String(record._id)) ?? [], registeredCourses: record.registeredCourses?.length ? record.registeredCourses : (byStudent.get(String(record._id)) ?? []).map((course: any) => course.name) })) })
    }
    console.info('[management] loaded records', { database: mongoose.connection.name, resource, collection: models[resource].collection.name, count: records.length })
    return json({ records: records.map((record: any) => ({ ...record, _id: String(record._id), lecturerId: record.lecturerId && typeof record.lecturerId === 'object' ? { ...record.lecturerId, _id: String(record.lecturerId._id) } : record.lecturerId ? String(record.lecturerId) : record.lecturerId })) })
  } catch (cause) { console.error('[management] records query failed', { resource, message: cause instanceof Error ? cause.message : cause }); return error('Records could not be loaded from MongoDB.', 503) }
}

export async function PUT(request: Request, context: { params: Promise<{ resource: string }> }) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  const recordId = id(body.id)
  if (!recordId) return error('A valid record id is required.')
  try {
    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      if (!await Lecturer.exists({ _id: lecturerId })) return error('Selected lecturer was not found.', 404)
      if (await Course.exists({ code, _id: { $ne: recordId } })) return error('A course with this code already exists.', 409)
      const record = await Course.findByIdAndUpdate(recordId, { code, name, lecturerId }, { new: true, runValidators: true }).lean()
      return record ? json({ record }) : error('Course was not found.', 404)
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      if (await Lecturer.exists({ staffId, _id: { $ne: recordId } })) return error('A lecturer with this staff ID already exists.', 409)
      const record = await Lecturer.findByIdAndUpdate(recordId, { fullName, staffId, campus }, { new: true, runValidators: true }).lean()
      return record ? json({ record }) : error('Lecturer was not found.', 404)
    }
    if (resource === 'students') {
      const { fullName, ugr, department, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      const requestedCourseNames = Array.isArray(body.courseNames) ? body.courseNames.map((value: unknown) => text(value)).filter(Boolean) : []
      const selectedCourses = courseIds.length ? await Course.find({ _id: { $in: courseIds } }).select('name').lean() : []
      const courseNames = requestedCourseNames.length ? requestedCourseNames : selectedCourses.map((course: any) => course.name)
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      if (await Student.exists({ ugr, _id: { $ne: recordId } })) return error('A student with this UGR already exists.', 409)
      const record = await Student.findByIdAndUpdate(recordId, { fullName, ugr, department, campus, phone, registeredCourses: courseNames, registeredCourseIds: courseIds }, { new: true, runValidators: true }).lean()
      if (!record) return error('Student was not found.', 404)
      await Course.updateMany({ studentIds: recordId }, { $pull: { studentIds: recordId } })
      if (courseIds.length) await Course.updateMany({ _id: { $in: courseIds } }, { $addToSet: { studentIds: recordId } })
      return json({ record })
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    if (await Classroom.exists({ name, campus, _id: { $ne: recordId } })) return error('This classroom already exists on the selected campus.', 409)
    const record = await Classroom.findByIdAndUpdate(recordId, { name, campus, latitude, longitude, radiusMeters }, { new: true, runValidators: true }).lean()
    return record ? json({ record }) : error('Classroom was not found.', 404)
  } catch (cause: any) { return cause?.code === 11000 ? error('A record with one of these unique values already exists.', 409) : error('The record could not be updated in MongoDB.', 500) }
}

export async function DELETE(request: Request, context: { params: Promise<{ resource: string }> }) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  const recordId = id(new URL(request.url).searchParams.get('id'))
  if (!recordId) return error('A valid record id is required.')
  try {
    if (resource === 'lecturers' && await Course.exists({ lecturerId: recordId })) return error('This lecturer owns courses and cannot be deleted.', 409)
    if (resource === 'courses' && await AttendanceSession.exists({ courseId: recordId })) return error('This course has attendance sessions and cannot be deleted.', 409)
    if (resource === 'classrooms' && await AttendanceSession.exists({ classroomId: recordId })) return error('This classroom has attendance sessions and cannot be deleted.', 409)
    if (resource === 'students') await Course.updateMany({ studentIds: recordId }, { $pull: { studentIds: recordId } })
    const Model = models[resource]
    const record = await Model.findByIdAndDelete(recordId).lean()
    return record ? json({ deleted: true, id: recordId }) : error('Record was not found.', 404)
  } catch { return error('The record could not be deleted from MongoDB.', 500) }
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  let body: any
  try { body = await request.json() } catch { return error('Request body must be valid JSON.') }
  try {
    if (resource === 'courses') {
      const code = text(body.code).toUpperCase(), name = text(body.name), lecturerId = id(body.lecturerId)
      if (!code || !name || !lecturerId) return error('Course code, course name, and lecturer are required.')
      if (!await Lecturer.exists({ _id: lecturerId })) return error('Selected lecturer was not found.', 404)
      if (await Course.exists({ code })) return error('A course with this code already exists.', 409)
      return json({ record: await Course.create({ code, name, lecturerId, studentIds: [] }) }, 201)
    }
    if (resource === 'lecturers') {
      const fullName = text(body.fullName), staffId = text(body.staffId).toUpperCase(), campus = text(body.campus)
      if (!fullName || !staffId || !campus) return error('Full name, staff ID, and campus are required.')
      if (await Lecturer.exists({ staffId })) return error('A lecturer with this staff ID already exists.', 409)
      const email = `${staffId.toLowerCase()}@attendly.local`
      const user = await User.create({ name: fullName, email, role: 'LECTURER' })
      return json({ record: await Lecturer.create({ userId: user._id, fullName, staffId, campus }) }, 201)
    }
    if (resource === 'students') {
      const { fullName, ugr, department, campus, phone } = studentFields(body)
      const courseIds = Array.isArray(body.courseIds) ? body.courseIds.filter((value: unknown) => id(value)).map((value: unknown) => id(value)!) : []
      const requestedCourseNames = Array.isArray(body.courseNames) ? body.courseNames.map((value: unknown) => text(value)).filter(Boolean) : []
      const selectedCourses = courseIds.length ? await Course.find({ _id: { $in: courseIds } }).select('name').lean() : []
      const courseNames = requestedCourseNames.length ? requestedCourseNames : selectedCourses.map((course: any) => course.name)
      if (!fullName || !ugr || !campus || (phone && !/^09\d{8}$/.test(phone))) return error('Full name, UGR, campus, and a valid Ethiopian phone number are required.')
      if (await Student.exists({ ugr })) return error('A student with this UGR already exists.', 409)
      const user = await User.create({ name: fullName, email: `${ugr.toLowerCase()}@attendly.local`, role: 'STUDENT' })
      const record = await Student.create({ userId: user._id, fullName, ugr, department, campus, phone, registeredCourses: courseNames, registeredCourseIds: courseIds })
      if (courseIds.length) await Course.updateMany({ _id: { $in: courseIds } }, { $addToSet: { studentIds: record._id } })
      return json({ record }, 201)
    }
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    if (await Classroom.exists({ name, campus })) return error('This classroom already exists on the selected campus.', 409)
    return json({ record: await Classroom.create({ name, campus, latitude, longitude, radiusMeters }) }, 201)
  } catch (cause: any) {
    if (cause?.code === 11000) return error('A record with one of these unique values already exists.', 409)
    return error('The record could not be saved to MongoDB.', 500)
  }
}
