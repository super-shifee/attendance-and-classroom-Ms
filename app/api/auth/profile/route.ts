import { NextResponse } from 'next/server'
import { z } from 'zod'
import { headers } from 'next/headers'
import { auth } from '@/lib/auth'
import { connectDb, Lecturer, Student, User } from '@/lib/models'
import { normalizeUgr } from '@/lib/attendance-api'

const profileSchema = z.discriminatedUnion('role', [
  z.object({ role: z.literal('STUDENT'), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40), campus: z.string().trim().min(2).max(120), department: z.string().trim().max(120).default('Computer Science') }),
  z.object({ role: z.literal('LECTURER'), fullName: z.string().trim().min(2).max(120), staffId: z.string().trim().min(2).max(40), campus: z.string().trim().min(2).max(120) }),
])

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.email) return NextResponse.json({ error: 'Sign in before creating a profile.' }, { status: 401 })
  const parsed = profileSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Enter all required account information.' }, { status: 400 })
  await connectDb()
  const email = session.user.email.toLowerCase()
  const existing = await User.findOne({ email }).lean()
  if (existing) return NextResponse.json({ error: 'This account is already linked to a university profile.' }, { status: 409 })
  try {
    const input = parsed.data
    const normalizedUgr = input.role === 'STUDENT' ? normalizeUgr(input.ugr) : null
    const staffId = input.role === 'LECTURER' ? input.staffId.toUpperCase() : null
    if (normalizedUgr && await Student.exists({ ugr: normalizedUgr })) return NextResponse.json({ error: 'That registration number is already in use.' }, { status: 409 })
    if (staffId && await Lecturer.exists({ staffId })) return NextResponse.json({ error: 'That staff ID is already in use.' }, { status: 409 })
    const user = await User.create({ name: input.fullName, email, role: input.role })
    if (input.role === 'STUDENT') {
      const ugr = normalizedUgr!
      const student = await Student.create({ userId: user._id, fullName: input.fullName, ugr, department: input.department, campus: input.campus })
      return NextResponse.json({ role: user.role, studentId: student._id }, { status: 201 })
    }
    const lecturer = await Lecturer.create({ userId: user._id, fullName: input.fullName, staffId: staffId!, campus: input.campus })
    return NextResponse.json({ role: user.role, lecturerId: lecturer._id }, { status: 201 })
  } catch (cause: any) {
    await User.deleteOne({ email })
    return NextResponse.json({ error: cause?.code === 11000 ? 'This account information is already in use.' : 'The account could not be saved.' }, { status: cause?.code === 11000 ? 409 : 500 })
  }
}
