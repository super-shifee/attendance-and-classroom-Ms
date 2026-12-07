import { isWithinSignInLimit, retryAfterSeconds, signInWindow } from '@/lib/login-throttle'
import { connectDb, SignInRateLimit } from '@/lib/models'

export type SignInAttemptResult = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export function clientAddress(request: Request): string {
  return request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown'
}

export async function consumeSignInAttempt(request: Request, now = Date.now()): Promise<SignInAttemptResult> {
  await connectDb()
  const { startMs, endsAt } = signInWindow(now)
  const key = `sign-in:${clientAddress(request)}:${startMs}`
  const increment = () => SignInRateLimit.findOneAndUpdate(
    { key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: endsAt } },
    { upsert: true, new: true },
  ).lean() as Promise<{ count: number }>

  // Two first attempts in the same window can race on the unique key; the retry increments the existing counter.
  let counter: { count: number }
  try {
    counter = await increment()
  } catch (cause) {
    if ((cause as { code?: number })?.code !== 11000) throw cause
    counter = await increment()
  }

  if (isWithinSignInLimit(counter.count)) return { allowed: true }
  return { allowed: false, retryAfterSeconds: retryAfterSeconds(endsAt, now) }
}
