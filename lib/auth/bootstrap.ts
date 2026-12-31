import { getSql } from '@/lib/db'

/** True when at least one administrator exists. Fails closed if the database is unreachable. */
export async function adminExists(): Promise<boolean> {
  try {
    const sql = getSql()
    const [row] = await sql`select 1 as ok from public.users where role = 'ADMIN' limit 1`
    return Boolean(row)
  } catch {
    return true
  }
}
