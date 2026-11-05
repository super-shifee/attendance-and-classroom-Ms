import { headers } from 'next/headers'
import { NextResponse } from 'next/server'
import { z } from 'zod'
import { auth } from '@/lib/auth'
import { connectDb, Lecturer, Student, User } from '@/lib/models'

const registrationSchema = z.object({
  role: z.enum(['STUDENT', 'LECTURER', 'ADMIN']),
  email: z.string().email(),
})

const roleDefaults = {
  STUDENT: { name: 'Development Student', ugr: 'DEV-STUDENT' },
  LECTURER: { name: 'Development Lecturer', staffId: 'DEV-LECTURER', campus: 'AU Woliso Campus' },
  ADMIN: { name: 'Development Administrator' },
} as const

export async function POST(request: Request) {
  try {
    const input = registrationSchema.parse(await request.json())
    const session = await auth.api.getSession({ headers: await headers() })
    if (!session?.user?.email || session.user.email.toLowerCase() !== input.email.toLowerCase()) {
      return NextResponse.json({ error: 'The registration session is invalid. Please try again.' }, { status: 401 })
    }

    await connectDb()
    const existing = await User.findOne({ email: input.email.toLowerCase() }).lean()
    if (existing) return NextResponse.json({ error: 'This account is already registered. Please sign in.' }, { status: 409 })

    const defaults = roleDefaults[input.role]
    const user = await User.create({ name: defaults.name, email: input.email.toLowerCase(), role: input.role })

    try {
      if (input.role === 'STUDENT') {
        await Student.create({ userId: user._id, fullName: defaults.name, ugr: roleDefaults.STUDENT.ugr, campus: 'AU Woliso Campus' })
      } else if (input.role === 'LECTURER') {
        await Lecturer.create({ userId: user._id, fullName: defaults.name, staffId: roleDefaults.LECTURER.staffId, campus: roleDefaults.LECTURER.campus })
      }
    } catch (profileError) {
      await User.deleteOne({ _id: user._id })
      throw profileError
    }

    return NextResponse.json({ role: input.role }, { status: 201 })
  } catch (error) {
    if (error instanceof z.ZodError) return NextResponse.json({ error: error.issues[0]?.message || 'Invalid registration details.' }, { status: 400 })
    console.error('[v0] Development account registration failed:', error)
    return NextResponse.json({ error: 'This account may already be registered. Please sign in.' }, { status: 409 })
  }
}
