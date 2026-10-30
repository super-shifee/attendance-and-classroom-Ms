import { AttendanceSession } from '@/lib/models'
import { error, json, readJson, sessionIdSchema, withDb } from '@/lib/attendance-api'
import { z } from 'zod'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const closeSchema = z.object({ sessionId: sessionIdSchema })

export async function POST(request: Request) {
  return withDb('The attendance session could not be closed.', async () => {
    const read = await readJson(request)
    if (!read.ok) return read.response
    const parsed = closeSchema.safeParse(read.body)
    if (!parsed.success) return error('A valid sessionId is required.')
    const session = await AttendanceSession.findOneAndUpdate({ _id: parsed.data.sessionId, status: 'OPEN' }, { status: 'CLOSED', closedAt: new Date() }, { new: true })
    if (!session) return error('Open session not found', 404)
    return json({ session })
  })
}
