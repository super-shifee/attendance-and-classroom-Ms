/** A post-login destination must be a same-origin path, never a protocol-relative or backslash URL. */
export function safeNextPath(value: string | null | undefined): string | undefined {
  if (!value) return undefined
  if (!value.startsWith('/') || value.startsWith('//') || value.startsWith('/\\')) return undefined
  return value
}

export function loginRedirectPath(requestedPath?: string | null): string {
  const next = safeNextPath(requestedPath)
  if (!next || next === '/') return '/login'
  return `/login?next=${encodeURIComponent(next)}`
}
