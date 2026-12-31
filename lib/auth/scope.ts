import type { Db } from '@/lib/db'
import type { Actor } from './actor'

export type IdScope = 'all' | string[]

export type CourseRef = { id: string; code: string; name: string; lecturer_id: string; department_id: string | null }

export function actorHasDepartment(actor: Actor): actor is Actor & { departmentId: string } {
  return Boolean(actor.departmentId)
}

/** STAFF course visibility: ADMIN all, HOD own department, LECTURER assigned courses. */
export function canStaffViewCourse(actor: Actor, course: Pick<CourseRef, 'lecturer_id' | 'department_id'>) {
  if (actor.user.role === 'ADMIN') return true
  if (actor.user.role === 'HOD') return Boolean(actor.departmentId) && course.department_id === actor.departmentId
  if (actor.user.role === 'LECTURER') return Boolean(actor.lecturer) && course.lecturer_id === actor.lecturer!.id
  return false
}

export function canStaffManageCourse(actor: Actor, course: Pick<CourseRef, 'lecturer_id' | 'department_id'>) {
  if (actor.user.role === 'ADMIN') return true
  if (actor.user.role === 'HOD') return Boolean(actor.departmentId) && course.department_id === actor.departmentId
  return false
}

export async function loadCourseRef(sql: Db, courseId: string) {
  const [course] = await sql`select id, code, name, lecturer_id, department_id from public.courses where id = ${courseId} limit 1`
  return course as CourseRef | undefined
}

export function courseOwnedByLecturer(actor: Actor, course: Pick<CourseRef, 'lecturer_id'>) {
  return actor.user.role === 'LECTURER' && Boolean(actor.lecturer) && course.lecturer_id === actor.lecturer!.id
}

/** Course ids the actor can see: ADMIN/HOD/LECTURER via staff rules, STUDENT via enrollment. */
export async function visibleCourseIds(sql: Db, actor: Actor): Promise<IdScope> {
  if (actor.user.role === 'ADMIN') return 'all'
  if (actor.user.role === 'HOD') {
    if (!actor.departmentId) return []
    const rows = await sql`select id from public.courses where department_id = ${actor.departmentId}`
    return rows.map((row: any) => String(row.id))
  }
  if (actor.user.role === 'LECTURER') {
    if (!actor.lecturer) return []
    const rows = await sql`select id from public.courses where lecturer_id = ${actor.lecturer.id}`
    return rows.map((row: any) => String(row.id))
  }
  if (actor.user.role === 'STUDENT') {
    if (!actor.student) return []
    const rows = await sql`select course_id from public.course_enrollments where student_id = ${actor.student.id}`
    return rows.map((row: any) => String(row.course_id))
  }
  return []
}

/** Student ids the actor manages or teaches. */
export async function visibleStudentIds(sql: Db, actor: Actor): Promise<IdScope> {
  if (actor.user.role === 'ADMIN') return 'all'
  if (actor.user.role === 'HOD') {
    if (!actor.departmentId) return []
    const rows = await sql`select id from public.students where department_id = ${actor.departmentId}`
    return rows.map((row: any) => String(row.id))
  }
  if (actor.user.role === 'LECTURER') {
    if (!actor.lecturer) return []
    const rows = await sql`select distinct e.student_id as id from public.course_enrollments e
      join public.courses c on c.id = e.course_id where c.lecturer_id = ${actor.lecturer.id}`
    return rows.map((row: any) => String(row.id))
  }
  if (actor.user.role === 'STUDENT' && actor.student) return [actor.student.id]
  return []
}

export function departmentAllowed(actor: Actor, departmentId: string | null | undefined) {
  if (actor.user.role === 'ADMIN') return true
  if (actor.user.role === 'HOD') return Boolean(actor.departmentId) && Boolean(departmentId) && departmentId === actor.departmentId
  return false
}

export const workflowActorKey = (actor: Actor) => `user:${actor.user.id}`

export function requestOrigin(request: Request) {
  const configured = process.env.APP_URL?.trim()
  if (configured) {
    try {
      const url = new URL(configured)
      if (url.protocol === 'https:') return url.origin
    } catch { /* fall through to the request origin */ }
  }
  const headers = request.headers
  const host = headers.get('x-forwarded-host')?.split(',')[0]?.trim() || headers.get('host')
  const proto = headers.get('x-forwarded-proto')?.split(',')[0]?.trim()
  if (host) return `${proto === 'https' ? 'https' : 'http'}://${host}`
  return new URL(request.url).origin
}
