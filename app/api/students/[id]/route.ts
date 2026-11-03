import { Student, connectDb } from '@/lib/models'
import { NextResponse } from 'next/server'
import { studentInput } from '../route'
import mongoose from 'mongoose'
import { requireRole } from '@/lib/authorization'

export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  try { const { id } = await params; if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 }); await connectDb(); const parsed = studentInput.safeParse(await request.json()); if (!parsed.success) return NextResponse.json({ error: 'Enter all student information and select at least one course.' }, { status: 400 }); const record = await Student.findByIdAndUpdate(id, { $set: parsed.data }, { new: true, runValidators: true }).select('fullName ugr department campus phoneNumber registeredCourses createdAt').lean(); if (!record) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 }); return NextResponse.json({ record }) } catch (cause: any) { if (cause?.code === 11000) return NextResponse.json({ error: 'That UGR is already registered.' }, { status: 409 }); return NextResponse.json({ error: 'Could not update student record.' }, { status: 500 }) }
}

export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const authorization = await requireRole(['ADMIN'])
  if (authorization.error) return authorization.error
  try { const { id } = await params; if (!mongoose.isValidObjectId(id)) return NextResponse.json({ error: 'Invalid student id.' }, { status: 400 }); await connectDb(); const record = await Student.findByIdAndDelete(id); if (!record) return NextResponse.json({ error: 'Student record not found.' }, { status: 404 }); return NextResponse.json({ ok: true }) } catch { return NextResponse.json({ error: 'Could not delete student record.' }, { status: 500 }) }
}
