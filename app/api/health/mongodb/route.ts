import { json } from '@/lib/attendance-api'
import { MONGODB_DB_NAME, Student, connectDb, describeMongoError, getMongoConfigError } from '@/lib/models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function GET() {
  const configError = getMongoConfigError()
  if (configError) return json({ ok: false, status: configError.kind, error: configError.message }, 503)

  const started = Date.now()
  try {
    const connection = await connectDb()
    await connection.db!.admin().ping()
    const studentCount = await Student.estimatedDocumentCount()
    return json({ ok: true, status: 'connected', database: connection.name, expectedDatabase: MONGODB_DB_NAME, host: connection.host, studentCount, latencyMs: Date.now() - started })
  } catch (cause) {
    const { kind, message } = describeMongoError(cause)
    console.error('[health] MongoDB check failed:', kind, cause instanceof Error ? `${cause.name}: ${cause.message}` : cause)
    return json({ ok: false, status: kind, error: message }, 503)
  }
}
