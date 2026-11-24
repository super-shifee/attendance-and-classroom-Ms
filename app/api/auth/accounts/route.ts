import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getCurrentStaff, hashPassword, isSameOriginRequest } from '@/lib/auth'
import { connectDb, Lecturer, User, UserSession } from '@/lib/models'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const schema = z.object({ name: z.string().trim().min(2).max(100), email: z.string().trim().email().max(254), password: z.string().min(12).max(128), role: z.enum(['LECTURER', 'ADMIN']), staffId: z.string().trim().max(50).optional(), campus: z.string().trim().max(100).optional() }).superRefine((value, context) => {
  if (value.role === 'LECTURER' && (!value.staffId || value.staffId.length < 2 || !value.campus || value.campus.length < 2)) context.addIssue({ code: 'custom', message: 'Teacher accounts require a staff ID and campus.' })
})

export async function POST(request: Request) {
  if (!isSameOriginRequest(request)) return NextResponse.json({ error: 'Request origin is not allowed.' }, { status: 403 })
  let actor
  try { actor = await getCurrentStaff() } catch { return NextResponse.json({ error: 'Authentication service is temporarily unavailable.' }, { status: 503 }) }
  if (!actor) return NextResponse.json({ error: 'Sign in is required.' }, { status: 401 })
  if (actor.role !== 'ADMIN') return NextResponse.json({ error: 'Administrator access is required.' }, { status: 403 })
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Request body must be valid JSON.' }, { status: 400 }) }
  const parsed = schema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message || 'Invalid staff account details.' }, { status: 400 })
  try {
    await connectDb()
    const email = parsed.data.email.toLowerCase()
    const staffId = parsed.data.staffId?.toUpperCase()
    const passwordHash = await hashPassword(parsed.data.password)
    let user = await User.findOne({ email }).select('_id role').lean()
    if (user && user.role !== parsed.data.role) return NextResponse.json({ error: 'That email already belongs to another account role.' }, { status: 409 })
    if (parsed.data.role === 'LECTURER') {
      const assignedStaffId = await Lecturer.findOne({ staffId, ...(user ? { userId: { $ne: user._id } } : {}) }).select('_id').lean()
      if (assignedStaffId) return NextResponse.json({ error: 'That staff ID is already assigned to another teacher.' }, { status: 409 })
    }
    const isReset = Boolean(user)
    if (user) {
      await User.updateOne({ _id: user._id }, { $set: { name: parsed.data.name, passwordHash } })
      await UserSession.deleteMany({ userId: user._id })
      user = { ...user, name: parsed.data.name }
    } else {
      user = await User.create({ name: parsed.data.name, email, role: parsed.data.role, passwordHash })
    }
    if (parsed.data.role === 'LECTURER') {
      await Lecturer.findOneAndUpdate(
        { userId: user._id },
        { $set: { fullName: parsed.data.name, staffId, campus: parsed.data.campus } },
        { upsert: true, new: true, runValidators: true, setDefaultsOnInsert: true },
      )
    }
    return NextResponse.json({ user: { id: String(user._id), name: parsed.data.name, email, role: parsed.data.role }, reset: isReset }, { status: isReset ? 200 : 201 })
  } catch (error) {
    if ((error as any)?.code === 11000) return NextResponse.json({ error: 'A staff account with one of these unique values already exists.' }, { status: 409 })
    console.error('[auth] staff account provisioning failed', error instanceof Error ? error.message : error)
    return NextResponse.json({ error: 'Could not provision that staff account.' }, { status: 503 })
  }
}
