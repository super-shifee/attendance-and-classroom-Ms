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

function configuredOrigin(value: string, source: string) {
  const trimmed = value.trim().replace(/^['"]|['"]$/g, '')
  return validatePublicOrigin(trimmed.includes('://') ? trimmed : `https://${trimmed}`, source)
}

export function getPublicAppUrl(request?: Request) {
  const configured = process.env.APP_URL?.trim()
  if (configured) return configuredOrigin(configured, 'APP_URL')

  const productionUrl = process.env.VERCEL_PROJECT_PRODUCTION_URL?.trim()
  if (productionUrl) return configuredOrigin(productionUrl, 'VERCEL_PROJECT_PRODUCTION_URL')

  const forwardedHost = request?.headers.get('x-forwarded-host')
  const forwardedProto = request?.headers.get('x-forwarded-proto')
  if (forwardedHost && forwardedProto === 'https') return validatePublicOrigin(`https://${forwardedHost}`, 'deployment origin')

  throw new PublicUrlConfigurationError('APP_URL is not configured and VERCEL_PROJECT_PRODUCTION_URL is unavailable.')
}

export function attendanceUrl(token: string, request?: Request) {
  // Keep the token in the dynamic route so QR scanners and Next.js route params
  // receive the exact same canonical value without query-string coercion.
  return `${getPublicAppUrl(request)}/attendance/${encodeURIComponent(token)}`
}
