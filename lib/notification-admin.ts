import { timingSafeEqual } from 'node:crypto'
export function authorizeNotificationAdmin(request: Request): Response | null {
  const configuredSecret = process.env.NOTIFICATION_ADMIN_SECRET?.trim()
  if (!configuredSecret || configuredSecret.length < 32) {
    return Response.json({ error: 'Notification admin access is not configured. Set a strong NOTIFICATION_ADMIN_SECRET in the server environment.' }, { status: 503 })
  }

  const origin = request.headers.get('origin')
  if (origin) {
    try {
      if (new URL(origin).origin !== new URL(request.url).origin) {
        return Response.json({ error: 'Cross-origin notification requests are not allowed.' }, { status: 403 })
      }
    } catch {
      return Response.json({ error: 'Invalid request origin.' }, { status: 403 })
    }
  }

  const supplied = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '') ?? ''
  const suppliedBuffer = Buffer.from(supplied)
  const expectedBuffer = Buffer.from(configuredSecret)
  if (suppliedBuffer.length !== expectedBuffer.length || !timingSafeEqual(suppliedBuffer, expectedBuffer)) {
    return Response.json({ error: 'A valid notification admin secret is required.' }, { status: 401 })
  }

  return null
}
