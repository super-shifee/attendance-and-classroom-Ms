import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, Lecturer, Student, User } from '@/lib/models'

const inputSchema = z.object({ role: z.enum(['LECTURER', 'STUDENT', 'ADMIN']), email: z.string().email().optional(), ugr: z.string().trim().min(3).optional() })

export async function POST(request: Request) {
  try {
    const input = inputSchema.parse(await request.json())
    await connectDb()
    if (input.role === 'STUDENT') {
      if (!input.ugr) return NextResponse.json({ error: 'Enter your university registration number.' }, { status: 400 })
      const requestedUgr = input.ugr.trim().toUpperCase()
      const requestedCompactUgr = requestedUgr.replace(/[^A-Z0-9]/g, '')
      const candidates = await Student.find({}).select('fullName userId ugr').lean()
      const student = candidates.find((candidate: any) => {
        const storedUgr = String(candidate.ugr ?? '').trim().toUpperCase()
        return storedUgr === requestedUgr || storedUgr.replace(/[^A-Z0-9]/g, '') === requestedCompactUgr
      })
      if (!student) return NextResponse.json({ error: 'Student registration number not found. Check the UGR format and try again.' }, { status: 404 })
      const user = await User.findById(student.userId).select('email role').lean()
      if (!user || user.role !== 'STUDENT') return NextResponse.json({ error: 'The university record is not linked to an account.' }, { status: 409 })
      return NextResponse.json({ name: student.fullName, email: user.email, role: user.role })
    }
    if (!input.email) return NextResponse.json({ error: `Enter your registered ${input.role === 'ADMIN' ? 'administrator' : 'lecturer'} email.` }, { status: 400 })
    const user = await User.findOne({ email: input.email.trim().toLowerCase(), role: input.role }).select('email name role').lean()
    const lecturer = input.role === 'LECTURER' && user ? await Lecturer.findOne({ userId: user._id }).select('fullName').lean() : null
    if (!user || (input.role === 'LECTURER' && !lecturer)) return NextResponse.json({ error: `${input.role === 'ADMIN' ? 'Administrator' : 'Lecturer'} email not found.` }, { status: 404 })
    return NextResponse.json({ name: lecturer?.fullName || user.name, email: user.email, role: user.role })
  } catch (error) {
    return NextResponse.json({ error: error instanceof z.ZodError ? error.issues[0]?.message : 'The university record could not be verified.' }, { status: 400 })
  }
}
