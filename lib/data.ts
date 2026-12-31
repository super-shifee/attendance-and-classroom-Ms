import type { Db } from '@/lib/db'
import { computeStudentAttendance, isFinalizedSession, type AttendanceSessionLite } from '@/lib/attendance-stats'

export type StaffCourse = {
  id: string
  code: string
  name: string
  lecturerId: string | null
  lecturerName: string
  departmentId: string | null
  enrolled: number
}

export async function loadCoursesForActor(sql: Db, actor: { role: string; lecturerId?: string | null; departmentId?: string | null }): Promise<StaffCourse[]> {
  const lecturerId: string | null = actor.lecturerId ?? null
  const departmentId: string | null = actor.departmentId ?? null
  const rows = actor.role === 'ADMIN'
    ? await sql`select c.id, c.code, c.name, c.lecturer_id, c.department_id, l.full_name as lecturer_name,
          (select count(*)::int from public.course_enrollments e where e.course_id = c.id) as enrolled
        from public.courses c left join public.lecturers l on l.id = c.lecturer_id order by c.code asc`
    : actor.role === 'HOD'
      ? await sql`select c.id, c.code, c.name, c.lecturer_id, c.department_id, l.full_name as lecturer_name,
            (select count(*)::int from public.course_enrollments e where e.course_id = c.id) as enrolled
          from public.courses c left join public.lecturers l on l.id = c.lecturer_id
          where c.department_id = ${departmentId} order by c.code asc`
      : await sql`select c.id, c.code, c.name, c.lecturer_id, c.department_id, l.full_name as lecturer_name,
            (select count(*)::int from public.course_enrollments e where e.course_id = c.id) as enrolled
          from public.courses c left join public.lecturers l on l.id = c.lecturer_id
          where c.lecturer_id = ${lecturerId} order by c.code asc`
  return rows
    .filter((row: any) => !/^(CS)?301$/i.test(String(row.code ?? '').trim()) && !/^data structures?$/i.test(String(row.name ?? '').trim()))
    .map((row: any) => ({
      id: String(row.id),
      code: row.code,
      name: row.name,
      lecturerId: row.lecturer_id ? String(row.lecturer_id) : null,
      lecturerName: row.lecturer_name ?? 'Unassigned',
      departmentId: row.department_id ?? null,
      enrolled: Number(row.enrolled ?? 0),
    }))
}

export async function loadSessionsForCourses(sql: Db, courseIds: string[]): Promise<AttendanceSessionLite[]> {
  if (!courseIds.length) return []
  const rows = await sql`select id, course_id, starts_at, expires_at, status
    from public.attendance_sessions where course_id in ${sql(courseIds)} order by starts_at desc`
  return rows.map((row: any) => ({
    id: String(row.id),
    courseId: String(row.course_id),
    startsAt: new Date(row.starts_at).toISOString(),
    expiresAt: new Date(row.expires_at).toISOString(),
    status: row.status,
  }))
}

export type SimpleRecord = {
  id: string
  studentId: string
  sessionId: string
  courseId: string
  status: string
}

export async function loadRecordsForCourses(sql: Db, courseIds: string[]): Promise<SimpleRecord[]> {
  if (!courseIds.length) return []
  const rows = await sql`select id, student_id, session_id, course_id, status
    from public.attendance_records where course_id in ${sql(courseIds)}`
  return rows.map((row: any) => ({
    id: String(row.id),
    studentId: String(row.student_id),
    sessionId: String(row.session_id),
    courseId: String(row.course_id),
    status: row.status,
  }))
}

export type TimetableEntry = {
  id: string
  courseId: string
  courseCode: string
  courseName: string
  lecturerName: string
  classroomId: string | null
  classroomName: string | null
  classroomCampus: string | null
  dayOfWeek: number
  startTime: string
  endTime: string
}

export async function loadTimetable(sql: Db, courseIds: string[] | 'all'): Promise<TimetableEntry[]> {
  if (courseIds !== 'all' && !courseIds.length) return []
  const base = sql`select t.id, t.course_id, t.classroom_id, t.day_of_week, t.start_time, t.end_time,
      c.code as course_code, c.name as course_name, l.full_name as lecturer_name,
      r.name as classroom_name, r.campus as classroom_campus
    from public.timetable_entries t
    join public.courses c on c.id = t.course_id
    left join public.lecturers l on l.id = c.lecturer_id
    left join public.classrooms r on r.id = t.classroom_id`
  const rows = courseIds === 'all'
    ? await sql`${base} order by t.day_of_week asc, t.start_time asc`
    : await sql`${base} where t.course_id in ${sql(courseIds)} order by t.day_of_week asc, t.start_time asc`
  return rows
    .filter((row: any) => !/^(CS)?301$/i.test(String(row.course_code ?? '').trim()) && !/^data structures?$/i.test(String(row.course_name ?? '').trim()))
    .map((row: any) => ({
      id: String(row.id),
      courseId: String(row.course_id),
      courseCode: row.course_code,
      courseName: row.course_name,
      lecturerName: row.lecturer_name ?? 'Unassigned',
      classroomId: row.classroom_id ? String(row.classroom_id) : null,
      classroomName: row.classroom_name ?? null,
      classroomCampus: row.classroom_campus ?? null,
      dayOfWeek: Number(row.day_of_week),
      startTime: String(row.start_time).slice(0, 5),
      endTime: String(row.end_time).slice(0, 5),
    }))
}

export type CourseReport = {
  course: StaffCourse
  sessionsHeld: number
  enrolled: number
  average: number | null
  atRisk: number
}

/** Per-course attendance summary: finalized sessions only, PRESENT+LATE attended, EXCUSED excluded. */
export async function loadCourseReports(sql: Db, courses: StaffCourse[], requiredThreshold = 75): Promise<CourseReport[]> {
  if (!courses.length) return []
  const ids = courses.map((course) => course.id)
  const [sessions, records, enrollmentRows] = await Promise.all([
    loadSessionsForCourses(sql, ids),
    loadRecordsForCourses(sql, ids),
    sql`select course_id, student_id from public.course_enrollments where course_id in ${sql(ids)}`,
  ])
  const studentsByCourse = new Map<string, string[]>()
  for (const row of enrollmentRows) {
    const list = studentsByCourse.get(String(row.course_id)) ?? []
    list.push(String(row.student_id))
    studentsByCourse.set(String(row.course_id), list)
  }
  return courses.map((course) => {
    const courseSessions = sessions.filter((session) => session.courseId === course.id)
    const courseRecords = records.filter((record) => record.courseId === course.id)
    const studentIds = studentsByCourse.get(course.id) ?? []
    const percentages = studentIds
      .map((studentId) => computeStudentAttendance(courseSessions, courseRecords, studentId).percentage)
      .filter((value): value is number => value !== null)
    return {
      course,
      sessionsHeld: courseSessions.filter((session) => isFinalizedSession(session)).length,
      enrolled: studentIds.length,
      average: percentages.length ? Math.round(percentages.reduce((total, value) => total + value, 0) / percentages.length) : null,
      atRisk: percentages.filter((value) => value < requiredThreshold).length,
    }
  })
}

export async function loadSentAnnouncements(sql: Db, userId: string): Promise<AnnouncementItem[]> {
  const rows = await sql`select n.title, n.message, n.created_at, n.recipient_type, c.code as course_code, c.name as course_name
    from public.notifications n left join public.courses c on c.id = n.course_id
    where n.initiated_by = ${`user:${userId}`} order by n.created_at desc limit 50`
  return rows.map((row: any, index: number) => ({
    id: `${row.created_at}-${index}`,
    title: row.title || 'Announcement',
    message: row.message,
    authorName: row.recipient_type === 'department' ? 'Department announcement' : row.recipient_type === 'all' ? 'Everyone on Attendly' : 'Course announcement',
    courseCode: row.course_code ?? null,
    courseName: row.course_name ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  }))
}

export type AnnouncementItem = {
  id: string
  title: string
  message: string
  authorName: string
  courseCode: string | null
  courseName: string | null
  createdAt: string
}

export async function loadAnnouncementsForUser(sql: Db, user: { id: string; studentId?: string | null }): Promise<AnnouncementItem[]> {
  const rows = user.studentId
    ? await sql`select i.id, i.title, i.message, i.lecturer_name, i.created_at,
          coalesce(author.name, i.lecturer_name, 'Attendly') as author_name, c.code as course_code, c.name as course_name
        from public.in_app_notifications i
        left join public.users author on author.id = i.author_user_id
        left join public.notifications n on n.id = i.campaign_id
        left join public.courses c on c.id = n.course_id
        where i.user_id = ${user.id} or i.student_id = ${user.studentId}
        order by i.created_at desc limit 100`
    : await sql`select i.id, i.title, i.message, i.lecturer_name, i.created_at,
          coalesce(author.name, i.lecturer_name, 'Attendly') as author_name, c.code as course_code, c.name as course_name
        from public.in_app_notifications i
        left join public.users author on author.id = i.author_user_id
        left join public.notifications n on n.id = i.campaign_id
        left join public.courses c on c.id = n.course_id
        where i.user_id = ${user.id}
        order by i.created_at desc limit 100`
  return rows.map((row: any) => ({
    id: String(row.id),
    title: row.title || 'Announcement',
    message: row.message,
    authorName: row.author_name ?? row.lecturer_name ?? 'Attendly',
    courseCode: row.course_code ?? null,
    courseName: row.course_name ?? null,
    createdAt: new Date(row.created_at).toISOString(),
  }))
}
