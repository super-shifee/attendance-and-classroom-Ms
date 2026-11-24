import { NextResponse } from 'next/server'
import { getCurrentStaff } from '@/lib/auth'

export const dynamic = 'force-dynamic'

export async function GET() {
  try {
    const user = await getCurrentStaff()
    return NextResponse.json({ user }, { status: user ? 200 : 401 })
  } catch {
    return NextResponse.json({ error: 'Session check is temporarily unavailable.' }, { status: 503 })
  }
}
