export const MAX_FAILED_LOGIN_ATTEMPTS = 5
export const LOCKOUT_MS = 15 * 60 * 1000
export const SIGN_IN_IP_LIMIT = 20
export const SIGN_IN_IP_WINDOW_MS = 10 * 60 * 1000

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
export function signInWindow(now = Date.now()) {
  const startMs = Math.floor(now / SIGN_IN_IP_WINDOW_MS) * SIGN_IN_IP_WINDOW_MS
  return { startMs, endsAt: new Date(startMs + SIGN_IN_IP_WINDOW_MS) }
}

export function isWithinSignInLimit(attemptCount: number): boolean {
  return attemptCount <= SIGN_IN_IP_LIMIT
}
