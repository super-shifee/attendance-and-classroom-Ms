import { Course, Classroom, Lecturer, User, connectDb } from '@/lib/models'
import { error, json } from '@/lib/attendance-api'
import { requireRole } from '@/lib/authorization'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type SeedInput = { courses?: Array<{ code: string; name: string; lecturerStaffId: string }>; lecturers?: Array<{ fullName: string; staffId: string; campus: string }>; classrooms?: Array<{ name: string; campus: string; latitude: number; longitude: number; radiusMeters?: number }> }
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export async function POST(request: Request) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const configuredToken = process.env.SEED_ADMIN_TOKEN?.trim()
  if (!configuredToken) return error('Seed execution is disabled until SEED_ADMIN_TOKEN is configured.', 503)
  if (request.headers.get('x-seed-token') !== configuredToken) return error('Unauthorized seed request.', 401)
  try { await connectDb() } catch { return error('MongoDB is unavailable.', 503) }
  let input: SeedInput
  try { input = await request.json() } catch { return error('Request body must be valid JSON.') }
  const summary = { inserted: 0, existing: 0, failed: 0, errors: [] as string[] }
  for (const item of input.lecturers || []) {
    const fullName = clean(item.fullName), staffId = clean(item.staffId).toUpperCase(), campus = clean(item.campus)
    if (!fullName || !staffId || !campus) { summary.failed++; summary.errors.push('Invalid lecturer seed record.'); continue }
    try { const existing = await Lecturer.findOne({ staffId }); if (existing) { summary.existing++; continue }; const user = await User.create({ name: fullName, email: `${staffId.toLowerCase()}@attendly.local`, role: 'LECTURER' }); await Lecturer.create({ userId: user._id, fullName, staffId, campus }); summary.inserted++ } catch { summary.failed++; summary.errors.push(`Could not seed lecturer ${staffId}.`) }
  }
  for (const item of input.courses || []) {
    const code = clean(item.code).toUpperCase(), name = clean(item.name), lecturerStaffId = clean(item.lecturerStaffId).toUpperCase()
    if (!code || !name || !lecturerStaffId) { summary.failed++; summary.errors.push('Invalid course seed record.'); continue }
    try { if (await Course.exists({ code })) { summary.existing++; continue }; const lecturer = await Lecturer.findOne({ staffId: lecturerStaffId }); if (!lecturer) throw new Error(`Lecturer ${lecturerStaffId} not found`); await Course.create({ code, name, lecturerId: lecturer._id, studentIds: [] }); summary.inserted++ } catch (cause) { summary.failed++; summary.errors.push(cause instanceof Error ? cause.message : `Could not seed course ${code}.`) }
  }
  for (const item of input.classrooms || []) {
    const name = clean(item.name), campus = clean(item.campus), latitude = Number(item.latitude), longitude = Number(item.longitude), radiusMeters = Number(item.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || radiusMeters < 10) { summary.failed++; summary.errors.push('Invalid classroom seed record.'); continue }
    try { if (await Classroom.exists({ name, campus })) { summary.existing++; continue }; await Classroom.create({ name, campus, latitude, longitude, radiusMeters }); summary.inserted++ } catch { summary.failed++; summary.errors.push(`Could not seed classroom ${name}.`) }
  }
  return json(summary)
}
