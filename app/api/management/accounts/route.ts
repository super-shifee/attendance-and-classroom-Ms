import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { requireRole } from '@/lib/authorization'
import { connectDb, Lecturer, User } from '@/lib/models'
import { authEmail, normalizeLoginId } from '@/lib/auth-identifiers'

const schema = z.object({ role: z.enum(['LECTURER', 'ADMIN']), identifier: z.string().trim().min(1).max(80), password: z.string().min(8).max(128), name: z.string().trim().min(2).max(120).optional() })

export async function POST(request: Request) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid ID and a password of at least 8 characters.' }, { status: 400 })
  const input = parsed.data
  const identifier = normalizeLoginId(input.role, input.identifier)
  await connectDb()
  let user = null as any
  let previousEmail = ''
  if (input.role === 'LECTURER') {
    const lecturer = await Lecturer.findOne({ staffId: identifier }).select('userId fullName').lean()
    if (!lecturer) return NextResponse.json({ error: 'That lecturer ID is not registered.' }, { status: 404 })
    user = await User.findById(lecturer.userId)
    if (!user) return NextResponse.json({ error: 'The lecturer record is missing its account profile.' }, { status: 409 })
    previousEmail = user.email
  } else {
    user = await User.findOne({ role: 'ADMIN', adminId: identifier })
    if (!user) user = new User({ role: 'ADMIN', adminId: identifier, name: input.name || identifier })
    previousEmail = user.email || ''
  }
  const email = authEmail(input.role, identifier)
  const wasNew = user.isNew
  user.email = email
  if (input.name) user.name = input.name
  try {
    await user.save()
    const result = await auth.api.signUpEmail({ headers: await headers(), body: { name: user.name, email, password: input.password } })
    if ((result as any)?.error) throw new Error('The credential could not be created.')
    return NextResponse.json({ role: input.role, identifier, message: 'Credential provisioned.' }, { status: 201 })
  } catch {
    if (wasNew) await User.deleteOne({ _id: user._id })
    else if (previousEmail) await User.updateOne({ _id: user._id }, { $set: { email: previousEmail } })
    return NextResponse.json({ error: 'The credential could not be provisioned. It may already exist.' }, { status: 409 })
  }
}
