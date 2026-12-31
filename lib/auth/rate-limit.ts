import { getSql } from '@/lib/db'

const EMAIL_WINDOW_MS = 15 * 60 * 1000
const EMAIL_LOCK_MS = 15 * 60 * 1000
const EMAIL_MAX_FAILURES = 5
const IP_WINDOW_MS = 10 * 60 * 1000
const IP_LOCK_MS = 10 * 60 * 1000
const IP_MAX_ATTEMPTS = 20

async function bump(key: string, windowMs: number, maxFailures: number, lockMs: number) {
  const sql = getSql()
  const cutoff = new Date(Date.now() - windowMs)
  const lockUntil = new Date(Date.now() + lockMs)
  const [row] = await sql`insert into public.auth_rate_limits (key, failure_count, window_started_at, locked_until, updated_at)
    values (${key}, 1, now(), ${maxFailures <= 1 ? lockUntil : null}, now())
    on conflict (key) do update set
      failure_count = case when public.auth_rate_limits.window_started_at < ${cutoff} then 1 else public.auth_rate_limits.failure_count + 1 end,
      window_started_at = case when public.auth_rate_limits.window_started_at < ${cutoff} then now() else public.auth_rate_limits.window_started_at end,
      locked_until = case
        when (case when public.auth_rate_limits.window_started_at < ${cutoff} then 1 else public.auth_rate_limits.failure_count + 1 end) >= ${maxFailures}
          then ${lockUntil}
        else public.auth_rate_limits.locked_until
      end,
      updated_at = now()
    returning failure_count, locked_until`
  return { count: Number(row.failure_count), lockedUntil: row.locked_until as Date | null }
}

function retryAfterSeconds(until: Date | null | undefined) {
  if (!until) return 0
  return Math.max(0, Math.ceil((new Date(until).getTime() - Date.now()) / 1000))
}

export async function checkLoginLock(email: string, ip: string) {
  const sql = getSql()
  const keys = [`login:email:${email.toLowerCase()}`, `login:ip:${ip}`]
  const rows = await sql`select key, locked_until, failure_count from public.auth_rate_limits where key in ${sql(keys)}`
  const now = Date.now()
  const emailRow = rows.find((row: any) => row.key === keys[0])
  const ipRow = rows.find((row: any) => row.key === keys[1])
  if (emailRow?.locked_until && new Date(emailRow.locked_until).getTime() > now) {
    return { locked: true, retryAfterSeconds: retryAfterSeconds(emailRow.locked_until), message: 'Too many failed attempts. Try again in a few minutes.' }
  }
  if (ipRow?.locked_until && new Date(ipRow.locked_until).getTime() > now) {
    return { locked: true, retryAfterSeconds: retryAfterSeconds(ipRow.locked_until), message: 'Too many failed attempts from this network. Try again later.' }
  }
  return { locked: false, retryAfterSeconds: 0, message: '' }
}

export async function recordLoginFailure(email: string, ip: string) {
  await bump(`login:email:${email.toLowerCase()}`, EMAIL_WINDOW_MS, EMAIL_MAX_FAILURES, EMAIL_LOCK_MS)
  await bump(`login:ip:${ip}`, IP_WINDOW_MS, IP_MAX_ATTEMPTS, IP_LOCK_MS)
}

export async function clearLoginFailures(email: string) {
  const sql = getSql()
  await sql`delete from public.auth_rate_limits where key = ${`login:email:${email.toLowerCase()}`}`
}

/** Sliding-window limiter for privileged actions such as broadcasts. */
export async function consumeRateLimit(key: string, limit: number, windowSeconds: number) {
  const result = await bump(key, windowSeconds * 1000, limit, windowSeconds * 1000)
  if (result.count > limit) {
    return { allowed: false, retryAfterSeconds: retryAfterSeconds(result.lockedUntil) || windowSeconds }
  }
  return { allowed: true, retryAfterSeconds: 0 }
}
