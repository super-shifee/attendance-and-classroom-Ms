import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, Lecturer, Student, User } from '@/lib/models'
import { normalizeUgr } from '@/lib/attendance-api'

const inputSchema = z.object({ role: z.enum(['LECTURER', 'STUDENT']), email: z.string().email().optional(), ugr: z.string().trim().min(3).optional() })

export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await request.json())
    await connectDb()
    if (input.role === 'STUDENT') {
      if (!input.ugr) return NextResponse.json({ error: 'Enter your university registration number.' }, { status: 400 })
      const normalizedUgr = normalizeUgr(input.ugr)
      const students = await Student.find().select('fullName userId ugr').lean()
      const student = students.find((candidate: any) => normalizeUgr(String(candidate.ugr)) === normalizedUgr)
      if (!student) return NextResponse.json({ error: 'The university record could not be verified.' }, { status: 404 })
      const user = await User.findById(student.userId).select('email role').lean()
      if (!user || user.role !== 'STUDENT') return NextResponse.json({ error: 'The university record is not linked to an account.' }, { status: 409 })
      return NextResponse.json({ name: student.fullName, email: user.email, role: user.role })
    }
    if (!input.email) return NextResponse.json({ error: 'Enter your registered university email.' }, { status: 400 })
    const user = await User.findOne({ email: input.email.toLowerCase(), role: 'LECTURER' }).select('email name role').lean()
    const lecturer = user ? await Lecturer.findOne({ userId: user._id }).select('fullName').lean() : null
    if (!user || !lecturer) return NextResponse.json({ error: 'The university record could not be verified.' }, { status: 404 })
    return NextResponse.json({ name: lecturer.fullName, email: user.email, role: user.role })
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.issues[0]?.message : 'The university record could not be verified.' }, { status: 400 })
  }
}
