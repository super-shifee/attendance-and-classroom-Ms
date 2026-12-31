import { NextResponse } from 'next/server'
import { revokeCurrentSession } from '@/lib/auth/session'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

export async function POST() {
  try {
    await revokeCurrentSession()
  } catch (cause) {
    console.error('[auth] logout failed', cause instanceof Error ? cause.message : cause)
  }
  return NextResponse.json({ ok: true })
}
