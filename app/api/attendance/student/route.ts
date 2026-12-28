import { error, hashToken, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'
import { getSql } from '@/lib/db'
import { z } from 'zod'

const schema = z.object({ token: z.string().min(20), fullName: z.string().trim().min(2).max(120), ugr: z.string().trim().min(3).max(40) })

export async function POST(request: Request) {
  const unavailable = await requireDb(); if (unavailable) return unavailable
  const parsed = schema.safeParse(await request.json()); if (!parsed.success) return error('Enter a valid name and registration number')
  const sql = getSql()
  const [qr] = await sql`select id, course_id, expires_at from public.qr_tokens where token_hash = ${hashToken(parsed.data.token)} and revoked_at is null limit 1`
  if (!qr || new Date(qr.expires_at) <= new Date()) return error('Invalid or expired attendance session', 410)
  const matches = await sql`select id, full_name, ugr from public.students where upper(ugr) = upper(${normalizeUgr(parsed.data.ugr)})`
  if (matches.length > 1) return error('Multiple student records use this registration number.', 409)
  const student = matches[0]
  if (!student) return error('No student was found with that registration number. Use your official UGR or contact the administrator.', 404)
  if (normalizeName(student.full_name) !== normalizeName(parsed.data.fullName)) return error('The name does not match the registration number.', 403)
  const [course] = await sql`select id from public.courses where id = ${qr.course_id} and exists (select 1 from public.course_enrollments e where e.course_id = public.courses.id and e.student_id = ${student.id}) limit 1`
  if (!course) return error('Student is not enrolled in this course', 403)
  return json({ studentId: student.id, verified: true })
}
