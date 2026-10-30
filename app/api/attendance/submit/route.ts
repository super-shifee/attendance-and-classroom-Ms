import { error, readJson, submitAttendance, submitSchema, withDb } from '@/lib/attendance-api'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST(request: Request) {
  return withDb('Unable to record attendance. The database record was not saved.', async () => {
    const read = await readJson(request)
    if (!read.ok) return read.response
    const parsed = submitSchema.safeParse(read.body)
    if (!parsed.success) return error(parsed.error.issues[0]?.message ?? 'Invalid attendance request')
    return submitAttendance(parsed.data, request)
  })
}
