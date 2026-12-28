import postgres from 'postgres'

// This script is intentionally opt-in; it only creates records when an administrator runs it.
const url = (process.env.POSTGRES_URL_NON_POOLING || process.env.POSTGRES_URL || '').trim()
if (!url) throw new Error('POSTGRES_URL is not configured')

const sql = postgres(url, { prepare: false, max: 1 })

try {
  const [foundUser] = await sql`select id from public.users where email = ${'daniel.lecturer@attendly.local'} limit 1`
  const user = foundUser ?? (await sql`insert into public.users (name, email, role) values (${'Dr. Daniel'}, ${'daniel.lecturer@attendly.local'}, 'LECTURER') returning id`)[0]
  const [foundLecturer] = await sql`select id from public.lecturers where staff_id = ${'DAN001'} limit 1`
  const lecturer = foundLecturer ?? (await sql`insert into public.lecturers (user_id, full_name, staff_id, campus) values (${user.id}, ${'Dr. Daniel'}, ${'DAN001'}, ${'Main Campus'}) returning id`)[0]
  const [foundClassroom] = await sql`select id from public.classrooms where name = ${'204'} and campus = ${'Main Campus'} limit 1`
  const classroom = foundClassroom ?? (await sql`insert into public.classrooms (name, campus, latitude, longitude, radius_meters) values (${'204'}, ${'Main Campus'}, ${5.6037}, ${-0.187}, ${100}) returning id`)[0]

  const lecturerSpecs = [
    ['Pending Lecturer 01', 'lecturer01@pending.attendly.local', 'PENDING001'],
    ['Pending Lecturer 02', 'lecturer02@pending.attendly.local', 'PENDING002'],
    ['Pending Lecturer 03', 'lecturer03@pending.attendly.local', 'PENDING003'],
    ['Pending Lecturer 04', 'lecturer04@pending.attendly.local', 'PENDING004'],
    ['Pending Lecturer 05', 'lecturer05@pending.attendly.local', 'PENDING005'],
    ['Pending Lecturer 06', 'lecturer06@pending.attendly.local', 'PENDING006'],
    ['Pending Lecturer 07', 'lecturer07@pending.attendly.local', 'PENDING007'],
  ]
  const pendingLecturers = []
  for (const [name, email, staffId] of lecturerSpecs) {
    const [foundPendingUser] = await sql`select id from public.users where email = ${email} limit 1`
    const pendingUser = foundPendingUser ?? (await sql`insert into public.users (name, email, role) values (${name}, ${email}, 'LECTURER') returning id`)[0]
    const [foundPendingLecturer] = await sql`select id from public.lecturers where staff_id = ${staffId} limit 1`
    const pendingLecturer = foundPendingLecturer ?? (await sql`insert into public.lecturers (user_id, full_name, staff_id, campus) values (${pendingUser.id}, ${name}, ${staffId}, ${'Main Campus'}) returning id`)[0]
    pendingLecturers.push(pendingLecturer)
  }

  const registeredCourses = [
    ['OPERATING-SYSTEM', 'Operating System', 0],
    ['JAVA-PROGRAMMING', 'Java Programming', 1],
    ['SOFTWARE-ENGINEERING', 'Software Engineering', 2],
    ['AUTOMATA', 'Automata', 3],
    ['MICROPROCESSOR', 'Microprocessor', 4],
    ['DATABASE', 'Database', 5],
    ['WEB-PROGRAMMING', 'Web Programming', 6],
  ]
  const courses = []
  for (const [code, name, lecturerIndex] of registeredCourses) {
    const [foundCourse] = await sql`select id from public.courses where code = ${code} limit 1`
    const course = foundCourse
      ? (await sql`update public.courses set name = ${name}, lecturer_id = ${pendingLecturers[lecturerIndex].id} where id = ${foundCourse.id} returning id, name`)[0]
      : (await sql`insert into public.courses (code, name, lecturer_id) values (${code}, ${name}, ${pendingLecturers[lecturerIndex].id}) returning id, name`)[0]
    courses.push(course)
  }

  // Student ↔ course relationships live in course_enrollments; enrollments are
  // preserved by the migration and maintained by the course-management routes.
  const counts = {
    users: (await sql`select count(*)::int as n from public.users`)[0].n,
    lecturers: (await sql`select count(*)::int as n from public.lecturers`)[0].n,
    students: (await sql`select count(*)::int as n from public.students`)[0].n,
    courses: (await sql`select count(*)::int as n from public.courses`)[0].n,
    classrooms: (await sql`select count(*)::int as n from public.classrooms`)[0].n,
    courseEnrollments: (await sql`select count(*)::int as n from public.course_enrollments`)[0].n,
  }
  const database = (await sql`select current_database() as name`)[0].name
  console.log(JSON.stringify({ database, records: { userId: String(user.id), lecturerId: String(lecturer.id), courseIds: courses.map((course) => String(course.id)), classroomId: String(classroom.id) }, counts }))
} finally {
  await sql.end({ timeout: 3 }).catch(() => undefined)
}
