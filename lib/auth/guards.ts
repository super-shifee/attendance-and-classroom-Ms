import { headers } from 'next/headers'
import { redirect } from 'next/navigation'
import { NextResponse } from 'next/server'
import { getActor, roleHome, type Actor, type Role } from './actor'
import { loginRedirectPath } from './next-path'

export function unauthorized(message = 'Sign in is required.') {
  return NextResponse.json({ error: message }, { status: 401 })
}

export function forbidden(message = 'You do not have permission to do that.') {
  return NextResponse.json({ error: message }, { status: 403 })
}

export function isDenied(value: Actor | NextResponse): value is NextResponse {
  return value instanceof Response
}

/** Route handler guard: returns the actor or a 401/403 response to return directly. */
export async function requireApiActor(roles: Role[]): Promise<Actor | NextResponse> {
  const actor = await getActor()
  if (!actor) return unauthorized()
  if (!roles.includes(actor.user.role)) return forbidden()
  return actor
}

export async function requireAnyApiActor(): Promise<Actor | NextResponse> {
  const actor = await getActor()
  if (!actor) return unauthorized()
  return actor
}

/** Layout guard: redirects to /login or to the actor's own home when the role is not allowed. */
export async function requirePageActor(roles: Role[]): Promise<Actor> {
  const actor = await getActor()
  if (!actor) {
    const requestHeaders = await headers()
    redirect(loginRedirectPath(requestHeaders.get('x-pathname')))
  }
  if (!roles.includes(actor.user.role)) redirect(roleHome(actor.user.role))
  return actor
}

export function requirePageRole(role: Role) {
  return requirePageActor([role])
}
