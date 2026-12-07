import { NextResponse } from 'next/server'
import { normalizeUgr } from '@/lib/attendance-api'
import {
  fixedWindow,
  isWithinLimit,
  retryAfterSeconds,
  SIGN_IN_IP_LIMIT,
  SIGN_IN_IP_WINDOW_MS,
  STUDENT_VERIFY_IP_LIMIT,
  STUDENT_VERIFY_IP_WINDOW_MS,
  STUDENT_VERIFY_UGR_LIMIT,
  STUDENT_VERIFY_UGR_WINDOW_MS,
} from '@/lib/login-throttle'
import { connectDb, SignInRateLimit } from '@/lib/models'

export type AttemptResult = { allowed: true } | { allowed: false; retryAfterSeconds: number }

export function clientAddress(request: Request): string {
  return request.headers.get('x-real-ip')?.trim()
    || request.headers.get('x-forwarded-for')?.split(',')[0]?.trim()
    || 'unknown'
}

async function consumeAttempt(scope: string, limit: number, windowMs: number, now: number): Promise<AttemptResult> {
  await connectDb()
  const { startMs, endsAt } = fixedWindow(windowMs, now)
  const key = `${scope}:${startMs}`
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

  if (isWithinLimit(counter.count, limit)) return { allowed: true }
  return { allowed: false, retryAfterSeconds: retryAfterSeconds(endsAt, now) }
}

export function consumeSignInAttempt(request: Request, now = Date.now()): Promise<AttemptResult> {
  return consumeAttempt(`sign-in:ip:${clientAddress(request)}`, SIGN_IN_IP_LIMIT, SIGN_IN_IP_WINDOW_MS, now)
}

// Limits both the network and the specific UGR, so rotating addresses cannot probe one student's name indefinitely.
export async function studentVerificationRejection(request: Request, ugrInput: string, now = Date.now()): Promise<NextResponse | null> {
  const ugr = normalizeUgr(ugrInput)
  const byNetwork = await consumeAttempt(`student-verify:ip:${clientAddress(request)}`, STUDENT_VERIFY_IP_LIMIT, STUDENT_VERIFY_IP_WINDOW_MS, now)
  const result = byNetwork.allowed
    ? await consumeAttempt(`student-verify:ugr:${ugr}`, STUDENT_VERIFY_UGR_LIMIT, STUDENT_VERIFY_UGR_WINDOW_MS, now)
    : byNetwork
  if (result.allowed) return null
  return NextResponse.json(
    { error: 'Too many verification attempts. Try again later.' },
    { status: 429, headers: { 'Retry-After': String(result.retryAfterSeconds) } },
  )
}
