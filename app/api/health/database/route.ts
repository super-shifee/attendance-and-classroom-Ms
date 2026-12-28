import { json } from '@/lib/attendance-api'
import { getDbConfigError, pingDb } from '@/lib/db'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const configError = getDbConfigError()
  if (configError) return json({ ok: false, status: 'missing_configuration', error: 'POSTGRES_URL is not configured' }, 503)

  try {
    const { database } = await pingDb()
    return json({ ok: true, status: 'connected', database })
  } catch (cause) {
    console.error('[health] PostgreSQL ping failed', cause instanceof Error ? cause.message : cause)
    return json({ ok: false, status: 'unreachable', error: 'The database could not be reached. Check credentials, permissions, and network access.' }, 503)
  }
}
