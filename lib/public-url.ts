export class PublicUrlConfigurationError extends Error {}

function validatePublicOrigin(raw: string, source: string) {
  const value = raw.trim().replace(/^['"]|['"]$/g, '')
  if (!value) throw new PublicUrlConfigurationError(`${source} is not configured.`)

  let url: URL
  try {
    url = new URL(value)
  } catch {
    throw new PublicUrlConfigurationError(`${source} must be an absolute URL.`)
  }

  if (url.protocol !== 'https:') throw new PublicUrlConfigurationError(`${source} must use HTTPS.`)
  if (url.username || url.password || url.search || url.hash || url.pathname !== '/') {
    throw new PublicUrlConfigurationError(`${source} must be a clean HTTPS origin.`)
  }
  if (url.hostname === 'localhost' || url.hostname === '127.0.0.1' || url.hostname === '::1' || url.hostname.endsWith('.v0.build') || url.hostname.endsWith('.v0.app')) {
    throw new PublicUrlConfigurationError(`${source} must use the public production domain.`)
  }

  return url.origin
}

export function getPublicAppUrl(request?: Request) {
  const configured = process.env.APP_URL?.trim().replace(/^['"]|['"]$/g, '')
  if (configured) return validatePublicOrigin(configured, 'APP_URL')

  const forwardedHost = request?.headers.get('x-forwarded-host') ?? request?.headers.get('host')
  const forwardedProto = request?.headers.get('x-forwarded-proto') ?? 'https'
  if (forwardedHost) return validatePublicOrigin(`${forwardedProto}://${forwardedHost}`, 'deployment origin')

  throw new PublicUrlConfigurationError('APP_URL is not configured and no deployment origin was provided.')
}

export function attendanceUrl(token: string, request?: Request) {
  return `${getPublicAppUrl(request)}/attendance/${encodeURIComponent(token)}`
}
