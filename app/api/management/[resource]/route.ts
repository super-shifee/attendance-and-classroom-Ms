import { Course, Classroom, Lecturer, User } from '@/lib/models'
import { error, json, requireDb } from '@/lib/attendance-api'
import mongoose from 'mongoose'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type Resource = 'courses' | 'lecturers' | 'classrooms'
const models = { courses: Course, lecturers: Lecturer, classrooms: Classroom } as const

function isResource(value: string): value is Resource { return value in models }
function text(value: unknown) { return typeof value === 'string' ? value.trim() : '' }
function id(value: unknown) { return typeof value === 'string' && mongoose.Types.ObjectId.isValid(value) ? value : null }

export async function GET(request: Request, context: { params: Promise<{ resource: string }> }) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const { resource } = await context.params
  if (!isResource(resource)) return error('Unknown management resource.', 404)
  try {
    const query = resource === 'courses' ? Course.find().populate('lecturerId', 'fullName staffId').sort({ code: 1 }) : resource === 'lecturers' ? Lecturer.find().sort({ fullName: 1 }) : Classroom.find().sort({ name: 1 })
    return json({ records: await query.lean() })
  } catch { return error('Records could not be loaded from MongoDB.', 503) }
}

export async function POST(request: Request, context: { params: Promise<{ resource: string }> }) {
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
    const name = text(body.name), campus = text(body.campus), latitude = Number(body.latitude), longitude = Number(body.longitude), radiusMeters = Number(body.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || !Number.isFinite(radiusMeters) || radiusMeters < 10) return error('Classroom name, campus, coordinates, and a radius of at least 10 meters are required.')
    if (await Classroom.exists({ name, campus })) return error('This classroom already exists on the selected campus.', 409)
    return json({ record: await Classroom.create({ name, campus, latitude, longitude, radiusMeters }) }, 201)
  } catch (cause: any) {
    if (cause?.code === 11000) return error('A record with one of these unique values already exists.', 409)
    return error('The record could not be saved to MongoDB.', 500)
  }
}
