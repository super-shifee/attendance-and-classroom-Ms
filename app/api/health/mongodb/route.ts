import { json } from '@/lib/attendance-api'
import { connectDb, getMongoConfigError } from '@/lib/models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const configError = getMongoConfigError()
  if (configError) return json({ ok: false, status: 'missing_configuration', issue: configError.issue, requiredEnv: 'MONGODB_URI', error: configError.message }, 503)

  try {
    const connection = await connectDb()
    await connection.db?.admin().ping()
    return json({ ok: true, status: 'connected', database: connection.name })
  } catch (cause) {
    console.error('[health] MongoDB ping failed', cause instanceof Error ? cause.message : cause)
    return json({ ok: false, status: 'unreachable', error: 'MongoDB could not be reached. Check credentials, permissions, and network access.' }, 503)
  }
}
