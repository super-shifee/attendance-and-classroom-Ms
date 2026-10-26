import { Student, connectDb } from '@/lib/models'
import { NextResponse } from 'next/server'
import { z } from 'zod'

const courses = ['Operating System', 'Java Programming', 'Software Engineering', 'Automata', 'Microprocessor', 'Database', 'Web Programming']
const studentInput = z.object({ fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40), department: z.string().trim().max(120).optional().default(''), campus: z.string().trim().min(2).max(120), phoneNumber: z.string().trim().min(1).max(30), registeredCourses: z.array(z.enum(courses as [string, ...string[]])).min(1) })

export async function GET() {
  try { await connectDb(); const records = await Student.find({}).sort({ createdAt: -1 }).select('fullName ugr department campus phoneNumber registeredCourses createdAt').lean(); return NextResponse.json({ records }) } catch { return NextResponse.json({ error: 'Database connection is unavailable.' }, { status: 503 }) }
}

export async function POST(request: Request) {
  try { await connectDb(); const parsed = studentInput.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({ error: 'Enter all student information and select at least one course.' }, { status: 400 }); const record = await Student.create(parsed.data); return NextResponse.json({ record }, { status: 201 }) } catch (cause: any) { if (cause?.code === 11000) return NextResponse.json({ error: 'That UGR is already registered.' }, { status: 409 }); return NextResponse.json({ error: 'Could not save student record.' }, { status: 500 }) }
}

export { studentInput }
