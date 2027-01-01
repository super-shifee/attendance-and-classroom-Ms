import { NextResponse, type NextRequest } from 'next/server'

// Cheap first line of defence only: redirects browsers that have no session
// cookie at all. Real role and ownership checks always run server-side in
// layouts and route handlers.
const PUBLIC_PATHS = ['/login', '/setup', '/set-password', '/attendance', '/api']

export function proxy(request: NextRequest) {
  const { pathname, search } = request.nextUrl
  if (PUBLIC_PATHS.some((prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`))) {
    return NextResponse.next()
  }
  if (request.cookies.has('attendly_session')) {
    const requestHeaders = new Headers(request.headers)
    requestHeaders.set('x-pathname', `${pathname}${search}`)
    return NextResponse.next({ request: { headers: requestHeaders } })
  }

  const loginUrl = request.nextUrl.clone()
  loginUrl.pathname = '/login'
  loginUrl.search = ''
  if (pathname !== '/' || search) loginUrl.searchParams.set('next', `${pathname}${search}`)
  return NextResponse.redirect(loginUrl)
}

export const config = {
  matcher: ['/((?!api|_next/static|_next/image|.*\\..*).*)'],
}
