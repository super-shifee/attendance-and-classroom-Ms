import { error, json } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

type SeedInput = { courses?: Array<{ code: string; name: string; lecturerStaffId: string }>; lecturers?: Array<{ fullName: string; staffId: string; campus: string }>; classrooms?: Array<{ name: string; campus: string; latitude: number; longitude: number; radiusMeters?: number }> }
const clean = (value: unknown) => typeof value === 'string' ? value.trim() : ''

export async function POST(request: Request) {
  const configuredToken = process.env.SEED_ADMIN_TOKEN?.trim()
  if (!configuredToken) return error('Seed execution is disabled until SEED_ADMIN_TOKEN is configured.', 503)
  if (request.headers.get('x-seed-token') !== configuredToken) return error('Unauthorized seed request.', 401)
  const sql = getSql()
  try { await sql`select 1` } catch { return error('The database is unavailable.', 503) }
  const [defaultDepartment] = await sql`select id from public.departments where code = 'CS' limit 1`
  const departmentId = defaultDepartment?.id ?? null
  let input: SeedInput
  try { input = await request.json() } catch { return error('Request body must be valid JSON.') }
  const summary = { inserted: 0, existing: 0, failed: 0, errors: [] as string[] }
  for (const item of input.lecturers || []) {
    const fullName = clean(item.fullName), staffId = clean(item.staffId).toUpperCase(), campus = clean(item.campus)
    if (!fullName || !staffId || !campus) { summary.failed++; summary.errors.push('Invalid lecturer seed record.'); continue }
    try {
      const [existing] = await sql`select id from public.lecturers where staff_id = ${staffId} limit 1`
      if (existing) { summary.existing++; continue }
      const email = `${staffId.toLowerCase()}@attendly.local`
      await sql.begin(async (tx) => {
        const [user] = await tx`insert into public.users (name, email, role, department_id) values (${fullName}, ${email}, 'LECTURER', ${departmentId}) returning id`
        await tx`insert into public.lecturers (user_id, full_name, staff_id, campus, department_id) values (${user.id}, ${fullName}, ${staffId}, ${campus}, ${departmentId})`
      })
      summary.inserted++
    } catch { summary.failed++; summary.errors.push(`Could not seed lecturer ${staffId}.`) }
  }
  for (const item of input.courses || []) {
    const code = clean(item.code).toUpperCase(), name = clean(item.name), lecturerStaffId = clean(item.lecturerStaffId).toUpperCase()
    if (!code || !name || !lecturerStaffId) { summary.failed++; summary.errors.push('Invalid course seed record.'); continue }
    try {
      const [existing] = await sql`select id from public.courses where code = ${code} limit 1`
      if (existing) { summary.existing++; continue }
      const [lecturer] = await sql`select id from public.lecturers where staff_id = ${lecturerStaffId} limit 1`
      if (!lecturer) throw new Error(`Lecturer ${lecturerStaffId} not found`)
      await sql`insert into public.courses (code, name, lecturer_id, department_id) values (${code}, ${name}, ${lecturer.id}, ${departmentId})`
      summary.inserted++
    } catch (cause) { summary.failed++; summary.errors.push(cause instanceof Error ? cause.message : `Could not seed course ${code}.`) }
  }
  for (const item of input.classrooms || []) {
    const name = clean(item.name), campus = clean(item.campus), latitude = Number(item.latitude), longitude = Number(item.longitude), radiusMeters = Number(item.radiusMeters ?? 100)
    if (!name || !campus || !Number.isFinite(latitude) || !Number.isFinite(longitude) || radiusMeters < 10) { summary.failed++; summary.errors.push('Invalid classroom seed record.'); continue }
    try {
      const [existing] = await sql`select id from public.classrooms where name = ${name} and campus = ${campus} limit 1`
      if (existing) { summary.existing++; continue }
      await sql`insert into public.classrooms (name, campus, latitude, longitude, radius_meters, department_id) values (${name}, ${campus}, ${latitude}, ${longitude}, ${radiusMeters}, ${departmentId})`
      summary.inserted++
    } catch { summary.failed++; summary.errors.push(`Could not seed classroom ${name}.`) }
  }
  return json(summary)
}
