import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { connectDb, Student, User } from '@/lib/models'
import { normalizeUgr } from '@/lib/attendance-api'

const registrationSchema = z.object({ role: z.literal('STUDENT'), ugr: z.string().trim().min(3).max(40) })

export async function POST(request: Request) {
  const session = await auth.api.getSession({ headers: await headers() })
  if (!session?.user?.email) return NextResponse.json({ error: 'Authentication required.' }, { status: 401 })
  const parsed = registrationSchema.safeParse(await request.json())
  if (!parsed.success) return NextResponse.json({ error: 'Enter a valid UGR.' }, { status: 400 })
  const ugr = normalizeUgr(parsed.data.ugr)
  await connectDb()
  if (await Student.exists({ ugr })) return NextResponse.json({ error: 'That UGR is already registered.' }, { status: 409 })
  if (await User.exists({ email: session.user.email.toLowerCase() })) return NextResponse.json({ error: 'This account is already linked.' }, { status: 409 })
  try {
    const user = await User.create({ name: ugr, email: session.user.email.toLowerCase(), role: 'STUDENT' })
    const student = await Student.create({ userId: user._id, fullName: ugr, ugr, department: 'Computer Science', campus: 'AU Woliso Campus' })
    return NextResponse.json({ role: user.role, studentId: student._id }, { status: 201 })
  } catch (cause: any) {
    await User.deleteOne({ email: session.user.email.toLowerCase() })
    return NextResponse.json({ error: cause?.code === 11000 ? 'That UGR is already registered.' : 'The student account could not be saved.' }, { status: cause?.code === 11000 ? 409 : 500 })
  }
}
