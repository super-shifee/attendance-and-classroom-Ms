import { NextResponse } from 'next/server'
import { z } from 'zod'
import { authEmail, resolveAuthEmail, type AuthRole } from '@/lib/identity'

const schema = z.object({ role: z.enum(['STUDENT', 'LECTURER', 'ADMIN']), identifier: z.string().trim().min(1).max(80) })

export async function POST(request: Request) {
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Enter your identification number and password.' }, { status: 400 })
  const role = parsed.data.role as AuthRole
  const email = await resolveAuthEmail(role, parsed.data.identifier)
  return NextResponse.json({ email: email || authEmail(role, parsed.data.identifier) })
}
