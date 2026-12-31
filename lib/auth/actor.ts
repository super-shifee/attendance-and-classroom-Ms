import { cache } from 'react'
import { getSql } from '@/lib/db'
import { readSession } from './session'

export type Role = 'STUDENT' | 'LECTURER' | 'HOD' | 'ADMIN'
export const ROLES: Role[] = ['STUDENT', 'LECTURER', 'HOD', 'ADMIN']

export type Actor = {
  sessionId: string
  user: { id: string; name: string; email: string; role: Role; departmentId: string | null }
  student: { id: string; fullName: string; ugr: string; departmentId: string | null } | null
  lecturer: { id: string; fullName: string; staffId: string; departmentId: string | null } | null
  departmentId: string | null
}

export const roleHome = (role: Role | string | null | undefined) => {
  if (role === 'STUDENT') return '/student'
  if (role === 'LECTURER') return '/lecturer'
  if (role === 'HOD') return '/hod'
  if (role === 'ADMIN') return '/admin'
  return '/login'
}

export const roleLabel = (role: Role | string) => {
  if (role === 'STUDENT') return 'Student'
  if (role === 'LECTURER') return 'Lecturer'
  if (role === 'HOD') return 'Head of Department'
  if (role === 'ADMIN') return 'Administrator'
  return role
}

export const getActor = cache(async (): Promise<Actor | null> => {
  try {
    const session = await readSession()
    if (!session) return null
    const sql = getSql()
    const [[student], [lecturer]] = await Promise.all([
      sql`select id, full_name, ugr, department_id from public.students where user_id = ${session.userId} limit 1`,
      sql`select id, full_name, staff_id, department_id from public.lecturers where user_id = ${session.userId} limit 1`,
    ])
    return {
      sessionId: session.sessionId,
      user: {
        id: session.userId,
        name: session.name,
        email: session.email,
        role: session.role,
        departmentId: session.departmentId,
      },
      student: student
        ? { id: String(student.id), fullName: student.full_name, ugr: student.ugr, departmentId: student.department_id ?? null }
        : null,
      lecturer: lecturer
        ? { id: String(lecturer.id), fullName: lecturer.full_name, staffId: lecturer.staff_id, departmentId: lecturer.department_id ?? null }
        : null,
      departmentId: session.departmentId ?? lecturer?.department_id ?? student?.department_id ?? null,
    }
  } catch (cause) {
    console.error('[auth] actor lookup failed', cause instanceof Error ? cause.message : cause)
    return null
  }
})
