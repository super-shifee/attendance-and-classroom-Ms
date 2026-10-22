export class PublicUrlConfigurationError extends Error {}

export function getPublicAppUrl() {
  const raw = process.env.APP_URL?.trim().replace(/^['"]|['"]$/g, '')
  if (!raw) throw new PublicUrlConfigurationError('APP_URL is not configured.')

  let url: URL
  try {
    url = new URL(raw)
  } catch {
    throw new PublicUrlConfigurationError('APP_URL must be an absolute URL.')
  }

  if (url.protocol !== 'https:') throw new PublicUrlConfigurationError('APP_URL must use HTTPS.')
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new PublicUrlConfigurationError('APP_URL must be a clean HTTPS origin.')
  }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1' || url.hostname.endsWith('.v0.build') || url.hostname.endsWith('.v0.app')) {
    throw new PublicUrlConfigurationError('APP_URL must use the public production domain.')
  }

  return url.origin
}

export function attendanceUrl(token: string) {
  return `${getPublicAppUrl()}/attendance/${encodeURIComponent(token)}`
}
