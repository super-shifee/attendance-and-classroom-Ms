import postgres from 'postgres'

// Supabase serves POSTGRES_URL through pgBouncer's transaction pooler (port 6543),
// which does not support session-level prepared statements.
const CONNECT_OPTIONS = {
  prepare: false,
  max: 5,
  idle_timeout: 20,
  connect_timeout: 10,
}

export type Db = ReturnType<typeof postgres>

declare global {
  var __attendlySql: Db | undefined
  var __attendlySqlUrl: string | undefined
}

export function getDbConfigError() {
  return process.env.POSTGRES_URL?.trim() ? null : new Error('POSTGRES_URL is not configured')
}

export function getSql(): Db {
  const url = process.env.POSTGRES_URL?.trim()
  if (!url) throw new Error('POSTGRES_URL is not configured')
  if (!globalThis.__attendlySql || globalThis.__attendlySqlUrl !== url) {
    globalThis.__attendlySql = postgres(url, CONNECT_OPTIONS)
    globalThis.__attendlySqlUrl = url
  }
  return globalThis.__attendlySql
}

export async function pingDb() {
  const sql = getSql()
  const [row] = await sql`select current_database() as database`
  return row as { database: string }
}

export const isUniqueViolation = (cause: unknown) => (cause as { code?: string })?.code === '23505'
export const isForeignKeyViolation = (cause: unknown) => (cause as { code?: string })?.code === '23503'
