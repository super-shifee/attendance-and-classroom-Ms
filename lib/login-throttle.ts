export const MAX_FAILED_LOGIN_ATTEMPTS = 5
export const LOCKOUT_MS = 15 * 60 * 1000
export const SIGN_IN_IP_LIMIT = 20
export const SIGN_IN_IP_WINDOW_MS = 10 * 60 * 1000
export const STUDENT_VERIFY_IP_LIMIT = 30
export const STUDENT_VERIFY_IP_WINDOW_MS = 10 * 60 * 1000
export const STUDENT_VERIFY_UGR_LIMIT = 10
export const STUDENT_VERIFY_UGR_WINDOW_MS = 15 * 60 * 1000

export function isLockedOut(lockedUntil: Date | null | undefined, now = Date.now()): boolean {
  return Boolean(lockedUntil) && new Date(lockedUntil as Date).getTime() > now
}

export function retryAfterSeconds(lockedUntil: Date, now = Date.now()): number {
  return Math.max(1, Math.ceil((new Date(lockedUntil).getTime() - now) / 1000))
}

// Returns the lock expiry once the failure count reaches the limit, otherwise null.
export function lockoutAfterFailure(failedAttempts: number, now = Date.now()): Date | null {
  return failedAttempts >= MAX_FAILED_LOGIN_ATTEMPTS ? new Date(now + LOCKOUT_MS) : null
}

// Fixed windows: every attempt in the same window shares a key, and the counter expires when the window ends.
export function fixedWindow(windowMs: number, now = Date.now()) {
  const startMs = Math.floor(now / windowMs) * windowMs
  return { startMs, endsAt: new Date(startMs + windowMs) }
}

export function signInWindow(now = Date.now()) {
  return fixedWindow(SIGN_IN_IP_WINDOW_MS, now)
}

export function isWithinLimit(attemptCount: number, limit: number): boolean {
  return attemptCount <= limit
}

export function isWithinSignInLimit(attemptCount: number): boolean {
  return isWithinLimit(attemptCount, SIGN_IN_IP_LIMIT)
}
