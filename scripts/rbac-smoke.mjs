// Role-matrix integration test. Creates temporary fixtures, exercises the real
// HTTP endpoints against a running server, then removes everything it created.
//
// Usage:
//   pnpm dev   (in another terminal, or an already-running preview)
//   node --env-file-if-exists=.env.development.local scripts/rbac-smoke.mjs
//   SMOKE_BASE_URL=https://your-preview.example node ... scripts/rbac-smoke.mjs
import { createHash, randomBytes, scryptSync } from 'node:crypto'
import postgres from 'postgres'

const base = (process.env.SMOKE_BASE_URL || 'http://localhost:3000').replace(/\/$/, '')
const url = process.env.POSTGRES_URL?.trim()
if (!url) { console.error('POSTGRES_URL is not configured.'); process.exit(1) }
const sql = postgres(url, { prepare: false, max: 2 })

const suffix = randomBytes(3).toString('hex')
const password = `Smoke-${suffix}-Pass!`
const email = (name) => `rbac-smoke-${name}-${suffix}@attendly.test`
const hashPassword = (value) => {
  const salt = randomBytes(16)
  const key = scryptSync(value.normalize('NFKC'), salt, 64, { N: 16384, r: 8, p: 1, maxmem: 64 * 1024 * 1024 })
  return `scrypt$16384$8$1$${salt.toString('hex')}$${key.toString('hex')}`
}

const only = (process.env.SMOKE_ONLY || '').split(',').map((item) => item.trim()).filter(Boolean)
const want = (section) => !only.length || only.includes(section)

const results = []
function check(name, condition, detail = '') {
  results.push({ name, ok: Boolean(condition) })
  if (condition) console.log(`  ok   ${name}`)
  else console.error(`  FAIL ${name}${detail ? ` — ${detail}` : ''}`)
}

async function request(path, { cookie, method = 'GET', body } = {}) {
  const response = await fetch(`${base}${path}`, {
    method,
    redirect: 'manual',
    headers: {
      ...(body !== undefined ? { 'content-type': 'application/json' } : {}),
      ...(cookie ? { cookie } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  })
  const text = await response.text()
  let data = text
  try { data = JSON.parse(text) } catch { /* HTML or empty */ }
  return { status: response.status, data, location: response.headers.get('location') || '' }
}

async function login(address, pass = password) {
  const response = await fetch(`${base}/api/auth/login`, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ email: address, password: pass }),
  })
  const cookie = response.headers.getSetCookie().map((line) => line.split(';')[0]).join('; ')
  const data = await response.json().catch(() => ({}))
  return { status: response.status, cookie, data }
}

async function acceptInvite(inviteUrl) {
  const token = new URL(inviteUrl).searchParams.get('token') || ''
  const page = await request(`/set-password?token=${encodeURIComponent(token)}`)
  const response = await request('/api/auth/set-password', { method: 'POST', body: { token, password } })
  return { page, response, token }
}

const state = { adminEmail: null, createdUserIds: [], createdCourseId: null, createdLecturerId: null, createdStudentId: null, sessionId: null, token: null }

async function cleanup() {
  try {
    if (state.createdCourseId) {
      await sql`delete from public.attendance_records where course_id = ${state.createdCourseId}`
      await sql`delete from public.qr_tokens where course_id = ${state.createdCourseId}`
      await sql`delete from public.attendance_sessions where course_id = ${state.createdCourseId}`
      await sql`delete from public.notifications where course_id = ${state.createdCourseId}`
      await sql`delete from public.timetable_entries where course_id = ${state.createdCourseId}`
      await sql`delete from public.courses where id = ${state.createdCourseId}`
    }
    if (state.createdUserIds.length) {
      await sql`delete from public.notifications where initiated_by in ${sql(state.createdUserIds.map((id) => `user:${id}`))}`
    }
    await sql`delete from public.in_app_notifications where author_user_id in ${sql(state.createdUserIds.length ? state.createdUserIds : ['-'])}`
    await sql`delete from public.in_app_notifications where message like ${`%${suffix}%`}`
    if (state.createdStudentId) await sql`delete from public.students where id = ${state.createdStudentId}`
    if (state.createdLecturerId) await sql`delete from public.lecturers where id = ${state.createdLecturerId}`
    if (state.createdUserIds.length) await sql`delete from public.users where id in ${sql(state.createdUserIds)}`
    if (state.adminEmail) await sql`delete from public.users where lower(email) = ${state.adminEmail}`
    await sql`delete from public.auth_rate_limits where key like ${`%${suffix}%`}`
    await sql`delete from public.auth_rate_limits where key like 'login:ip:%'`
  } catch (cause) {
    console.error('Cleanup warning:', cause instanceof Error ? cause.message : cause)
  }
}

try {
  const [department] = await sql`select id, name from public.departments where code = 'CS' limit 1`
  if (!department) throw new Error('Run scripts/apply-migrations.mjs first (CS department missing).')

  // --- First administrator bootstrap -----------------------------------------
  console.log('\nBootstrap')
  state.adminEmail = email('admin')
  const setup = await request('/api/auth/setup', { method: 'POST', body: { name: 'Smoke Admin', email: state.adminEmail, password } })
  check('first-admin setup creates an admin', setup.status === 201 && setup.data.redirect === '/admin', `${setup.status}`)
  const setupAgain = await request('/api/auth/setup', { method: 'POST', body: { name: 'Second Admin', email: email('admin2'), password } })
  check('setup closes after the first admin', setupAgain.status === 409)
  const admin = await login(state.adminEmail)
  check('admin can sign in', admin.status === 200 && admin.cookie.includes('attendly_session'))
  const adminCookie = admin.cookie

  // --- Provision lecturer, student, HOD through the authenticated API -------
  console.log('\nProvisioning via invite links')
  const staffId = `TST${suffix}`.toUpperCase()
  const lecturerEmail = email('lecturer')
  const lecturerCreate = await request('/api/management/lecturers', { cookie: adminCookie, method: 'POST', body: { fullName: `Test Lecturer ${suffix}`, staffId, campus: 'Main Campus', departmentId: department.id, email: lecturerEmail } })
  check('admin creates a lecturer record', lecturerCreate.status === 201, JSON.stringify(lecturerCreate.data).slice(0, 120))
  if (lecturerCreate.status !== 201) throw new Error('Cannot continue without the lecturer fixture')
  state.createdLecturerId = lecturerCreate.data.record._id
  state.createdUserIds.push(lecturerCreate.data.record.userId)

  const lecturerInvite = await request(`/api/admin/users/${lecturerCreate.data.record.userId}/invite`, { cookie: adminCookie, method: 'POST' })
  check('admin issues lecturer invite link', lecturerInvite.status === 200 && typeof lecturerInvite.data.inviteUrl === 'string')
  const lecturerInviteAccept = await acceptInvite(lecturerInvite.data.inviteUrl)
  check('invite link opens the set-password page', lecturerInviteAccept.page.status === 200)
  check('invite sets the lecturer password', lecturerInviteAccept.response.status === 200)
  const reuse = await request('/api/auth/set-password', { method: 'POST', body: { token: lecturerInviteAccept.token, password } })
  check('invite link is single-use', reuse.status === 410)
  const lecturerLogin = await login(lecturerEmail)
  check('lecturer can sign in', lecturerLogin.status === 200)
  const lecturerCookie = lecturerLogin.cookie

  const courseCode = `TST-${suffix}`.toUpperCase()
  const courseCreate = await request('/api/management/courses', { cookie: adminCookie, method: 'POST', body: { code: courseCode, name: `Test Course ${suffix}`, lecturerId: state.createdLecturerId, departmentId: department.id } })
  check('admin creates a course for the lecturer', courseCreate.status === 201, JSON.stringify(courseCreate.data).slice(0, 120))
  if (courseCreate.status !== 201) throw new Error('Cannot continue without the course fixture')
  state.createdCourseId = courseCreate.data.record._id
  const otherCourse = (await sql`select id from public.courses where code = 'OPERATING-SYSTEM' limit 1`)[0]

  // HOD
  const hodEmail = email('hod')
  const hodCreate = await request('/api/admin/users', { cookie: adminCookie, method: 'POST', body: { name: `Test HOD ${suffix}`, email: hodEmail, role: 'HOD', departmentId: department.id } })
  check('admin creates an HOD account', hodCreate.status === 201, JSON.stringify(hodCreate.data).slice(0, 120))
  const hodAccept = await acceptInvite(hodCreate.data.inviteUrl)
  check('HOD invite sets password', hodAccept.response.status === 200)
  state.createdUserIds.push(hodCreate.data.user.id)
  const hodLogin = await login(hodEmail)
  const hodCookie = hodLogin.cookie
  check('HOD can sign in', hodLogin.status === 200)

  // Student
  const ugr = `SMK/${suffix}`.toUpperCase()
  const studentEmail = `rbac-smoke-student-${suffix}@attendly.test`
  const studentCreate = await request('/api/management/students', { cookie: adminCookie, method: 'POST', body: { fullName: `Test Student ${suffix}`, ugr, campus: 'Main Campus', departmentId: department.id, courseIds: [state.createdCourseId], email: studentEmail } })
  check('admin creates a student enrolled in the course', studentCreate.status === 201, JSON.stringify(studentCreate.data).slice(0, 120))
  if (studentCreate.status !== 201) throw new Error('Cannot continue without the student fixture')
  state.createdStudentId = studentCreate.data.record._id
  state.createdUserIds.push(studentCreate.data.record.userId)
  const studentInvite = await request(`/api/admin/users/${studentCreate.data.record.userId}/invite`, { cookie: adminCookie, method: 'POST' })
  const studentAccept = await acceptInvite(studentInvite.data.inviteUrl)
  check('student invite sets password', studentAccept.response.status === 200)
  const studentLogin = await login(studentEmail)
  check('student can sign in', studentLogin.status === 200)
  const studentCookie = studentLogin.cookie

  // --- Unauthenticated access ------------------------------------------------
  console.log('\nUnauthenticated')
  for (const page of ['/student', '/lecturer', '/hod', '/admin']) {
    const response = await request(page)
    check(`anonymous ${page} redirects to /login`, response.status === 307 && response.location.includes('/login'), `${response.status} ${response.location}`)
  }
  for (const [label, path, method, body] of [
    ['sessions', '/api/attendance/sessions', 'GET'],
    ['records', '/api/attendance/records', 'GET'],
    ['submit', '/api/attendance/submit', 'POST', { token: 'x'.repeat(30) }],
    ['notifications', '/api/notifications', 'GET'],
    ['announcements', '/api/announcements', 'GET'],
    ['timetable', '/api/timetable', 'GET'],
    ['management', '/api/management/courses', 'GET'],
    ['students', '/api/students', 'GET'],
    ['admin users', '/api/admin/users', 'GET'],
    ['session info', '/api/auth/session', 'GET'],
  ]) {
    const response = await request(path, { method, body })
    check(`anonymous API ${label} → 401`, response.status === 401, `${response.status}`)
  }

  // --- Page access matrix ----------------------------------------------------
  if (want('pages')) {
  console.log('\nPage matrix')
  const redirectCase = async (cookie, path, expectedPath, label) => {
    const response = await request(path, { cookie })
    check(`${label} ${path} → ${expectedPath}`, response.status === 307 && response.location.endsWith(expectedPath), `${response.status} ${response.location}`)
  }
  await redirectCase(studentCookie, '/lecturer', '/student', 'student')
  await redirectCase(studentCookie, '/admin', '/student', 'student')
  await redirectCase(studentCookie, '/hod', '/student', 'student')
  await redirectCase(lecturerCookie, '/admin', '/lecturer', 'lecturer')
  await redirectCase(lecturerCookie, '/student', '/lecturer', 'lecturer')
  await redirectCase(hodCookie, '/admin', '/hod', 'hod')
  await redirectCase(hodCookie, '/lecturer', '/hod', 'hod')

  const ownPage = async (cookie, path, label, expected = 200) => {
    const response = await request(path, { cookie })
    check(`${label} ${path} → ${expected}`, response.status === expected, `${response.status}`)
  }
  for (const path of ['/student', '/student/courses', '/student/qr', '/student/attendance', '/student/timetable', '/student/announcements', '/student/profile']) {
    await ownPage(studentCookie, path, 'student')
  }
  for (const path of ['/lecturer', '/lecturer/courses', `/lecturer/courses/${state.createdCourseId}`, '/lecturer/attendance', '/lecturer/students', '/lecturer/reports', '/lecturer/timetable', '/lecturer/announcements', '/lecturer/notifications', '/lecturer/profile']) {
    await ownPage(lecturerCookie, path, 'lecturer')
  }
  const foreignCourse = await request(`/lecturer/courses/${otherCourse.id}`, { cookie: lecturerCookie })
  check('lecturer cannot open another lecturer\'s course', typeof foreignCourse.data === 'string' && foreignCourse.data.includes('Course not found') && !foreignCourse.data.includes('Operating System'), `${foreignCourse.status}`)
  for (const path of ['/hod', '/hod/students', '/hod/lecturers', '/hod/courses', '/hod/classrooms', '/hod/timetable', '/hod/reports', '/hod/announcements', '/hod/department', '/hod/profile', `/hod/courses/${state.createdCourseId}`]) {
    await ownPage(hodCookie, path, 'hod')
  }
  for (const path of ['/admin', '/admin/accounts', '/admin/students', '/admin/lecturers', '/admin/courses', '/admin/classrooms', '/admin/timetable', '/admin/profile', `/admin/courses/${state.createdCourseId}`]) {
    await ownPage(adminCookie, path, 'admin')
  }
  const studentOnCourse = await request(`/lecturer/courses/${state.createdCourseId}`, { cookie: studentCookie })
  check('student is redirected away from lecturer course detail', studentOnCourse.status === 307)
  }

  // --- API matrix ------------------------------------------------------------
  if (want('api')) {
  console.log('\nAPI matrix')
  const denied = async (cookie, path, label, method = 'GET', body) => {
    const response = await request(path, { cookie, method, body })
    check(`${label} ${method} ${path} → 403`, response.status === 403, `${response.status}`)
  }
  await denied(studentCookie, '/api/attendance/sessions', 'student')
  await denied(studentCookie, '/api/attendance/course?courseId=' + state.createdCourseId, 'student')
  await denied(studentCookie, '/api/management/courses', 'student')
  await denied(studentCookie, '/api/admin/users', 'student')
  await denied(studentCookie, '/api/announcements', 'student', 'POST', { title: 'x', message: 'y', audience: 'course', courseId: state.createdCourseId })
  await denied(studentCookie, '/api/timetable', 'student', 'POST', { courseId: state.createdCourseId, dayOfWeek: 1, startTime: '09:00', endTime: '10:00' })
  await denied(studentCookie, '/api/attendance/close', 'student', 'POST', { sessionId: '0'.repeat(24) })
  await denied(lecturerCookie, '/api/management/courses', 'lecturer')
  await denied(lecturerCookie, '/api/admin/users', 'lecturer')
  await denied(lecturerCookie, '/api/students', 'lecturer')
  await denied(lecturerCookie, '/api/attendance/sessions', 'lecturer starts session for foreign course', 'POST', { courseId: otherCourse.id, classroomId: '0'.repeat(24), durationMinutes: 30, gracePeriodMinutes: 5 })
  await denied(lecturerCookie, '/api/announcements', 'lecturer posts to department', 'POST', { title: 'x', message: 'y', audience: 'department' })
  await denied(hodCookie, '/api/admin/departments', 'hod creates department', 'POST', { name: 'Nope', code: 'NO' })
  await denied(hodCookie, `/api/admin/users/${hodCreate.data.user.id}`, 'hod edits accounts', 'PATCH', { status: 'DISABLED' })
  await denied(hodCookie, '/api/announcements', 'hod announces to everyone', 'POST', { title: 'x', message: 'y', audience: 'all' })
  await denied(hodCookie, '/api/attendance/qr', 'hod generates QR', 'POST', { sessionId: '0'.repeat(24) })
  }

  // --- Attendance flow (identity from session) -------------------------------
  if (want('attendance')) {
  console.log('\nAttendance flow')
  const qrToken = randomBytes(32).toString('base64url')
  const startsAt = new Date(Date.now() - 5 * 60_000)
  const endsAt = new Date(Date.now() + 55 * 60_000)
  const [session] = await sql`insert into public.attendance_sessions (course_id, lecturer_id, classroom_id, starts_at, ends_at, expires_at, grace_period_minutes, status)
    values (${state.createdCourseId}, ${state.createdLecturerId}, (select id from public.classrooms limit 1), ${startsAt}, ${endsAt}, ${endsAt}, 10, 'OPEN') returning id`
  state.sessionId = session.id
  await sql`insert into public.qr_tokens (token_hash, session_id, course_id, lecturer_id, classroom_id, expires_at)
    values (${createHash('sha256').update(qrToken).digest('hex')}, ${session.id}, ${state.createdCourseId}, ${state.createdLecturerId}, (select id from public.classrooms limit 1), ${endsAt})`
  state.token = qrToken

  const validate = await request('/api/attendance/validate', { method: 'POST', body: { token: qrToken } })
  check('public QR validation still works', validate.status === 200 && validate.data.valid === true)
  const lecturerSubmit = await request('/api/attendance/submit', { cookie: lecturerCookie, method: 'POST', body: { token: qrToken } })
  check('lecturer cannot submit student attendance', lecturerSubmit.status === 403)
  const forged = await request('/api/attendance/submit', { cookie: studentCookie, method: 'POST', body: { token: qrToken, fullName: 'Forged Person', ugr: 'UGR/FAKE/1' } })
  check('student check-in succeeds while ignoring a forged name/UGR', forged.status === 201 && forged.data.record?.studentFullName === `Test Student ${suffix}` && forged.data.record?.ugr === ugr, `${forged.status} ${JSON.stringify(forged.data).slice(0, 140)}`)
  const duplicate = await request('/api/attendance/submit', { cookie: studentCookie, method: 'POST', body: { token: qrToken } })
  check('double check-in is rejected', duplicate.status === 409)

  const studentRecords = await request('/api/attendance/records', { cookie: studentCookie })
  check('student sees only own attendance records', studentRecords.status === 200 && studentRecords.data.records.every((record) => record.studentId === state.createdStudentId))
  const studentForgedQuery = await request(`/api/attendance/records?studentId=${lecturerCreate.data.record.userId}`, { cookie: studentCookie })
  check('student cannot read another student via query string', studentForgedQuery.status === 200 && studentForgedQuery.data.records.every((record) => record.studentId === state.createdStudentId))
  const lecturerRecords = await request(`/api/attendance/records?sessionId=${session.id}`, { cookie: lecturerCookie })
  check('owning lecturer sees the check-in', lecturerRecords.status === 200 && lecturerRecords.data.records.length === 1)
  const hodRecords = await request(`/api/attendance/records?sessionId=${session.id}`, { cookie: hodCookie })
  check('department HOD sees the check-in', hodRecords.status === 200 && hodRecords.data.records.length === 1)
  const hodClose = await request('/api/attendance/close', { cookie: hodCookie, method: 'POST', body: { sessionId: session.id } })
  check('HOD is read-only for sessions', hodClose.status === 403)
  const lecturerQr = await request('/api/attendance/qr', { cookie: lecturerCookie, method: 'POST', body: { sessionId: session.id } })
  const qrNeedsAppUrl = lecturerQr.status === 503 && String(lecturerQr.data?.error ?? '').includes('attendance URL is not configured')
  check('owning lecturer can refresh the QR (or gets the documented APP_URL setup error)', (lecturerQr.status === 200 && typeof lecturerQr.data.url === 'string') || qrNeedsAppUrl, `${lecturerQr.status}`)
  const lecturerOwnSessions = await request('/api/attendance/sessions', { cookie: lecturerCookie })
  check('lecturer session options are limited to own courses', lecturerOwnSessions.status === 200 && lecturerOwnSessions.data.options.courses.every((course) => course._id === state.createdCourseId))
  }

  // --- Announcements + timetable ---------------------------------------------
  if (want('announcements')) {
  console.log('\nAnnouncements and timetable')
  const lecturerPost = await request('/api/announcements', { cookie: lecturerCookie, method: 'POST', body: { title: `Smoke ${suffix}`, message: `Announcement ${suffix}`, audience: 'course', courseId: state.createdCourseId } })
  check('lecturer announces to own course', lecturerPost.status === 201 && lecturerPost.data.delivered === 1, `${lecturerPost.status} ${JSON.stringify(lecturerPost.data).slice(0, 120)}`)
  const studentFeed = await request('/api/announcements', { cookie: studentCookie })
  check('student receives the course announcement', studentFeed.status === 200 && studentFeed.data.announcements.some((item) => item.title === `Smoke ${suffix}`))
  const hodPost = await request('/api/announcements', { cookie: hodCookie, method: 'POST', body: { title: `Dept ${suffix}`, message: `Dept announcement ${suffix}`, audience: 'department' } })
  check('HOD announces to own department', hodPost.status === 201)
  const timetablePost = await request('/api/timetable', { cookie: lecturerCookie, method: 'POST', body: { courseId: state.createdCourseId, dayOfWeek: 1, startTime: '09:00', endTime: '10:00' } })
  check('lecturer cannot edit the timetable', timetablePost.status === 403)
  const hodTimetable = await request('/api/timetable', { cookie: hodCookie, method: 'POST', body: { courseId: state.createdCourseId, dayOfWeek: 1, startTime: '09:00', endTime: '10:00' } })
  check('HOD adds a timetable slot for a department course', hodTimetable.status === 201, `${hodTimetable.status} ${JSON.stringify(hodTimetable.data).slice(0, 100)}`)
  const studentTimetable = await request('/api/timetable', { cookie: studentCookie })
  check('student sees timetable for enrolled course', studentTimetable.status === 200 && studentTimetable.data.entries.length === 1)
  }

  // --- Account status takes effect immediately ------------------------------
  if (want('status')) {
  console.log('\nAccount disable / lockout')
  const disable = await request(`/api/admin/users/${studentCreate.data.record.userId}`, { cookie: adminCookie, method: 'PATCH', body: { status: 'DISABLED' } })
  check('admin disables the student account', disable.status === 200 && disable.data.user.status === 'DISABLED')
  const afterDisable = await request('/api/attendance/records', { cookie: studentCookie })
  check('disabled account loses its session immediately', afterDisable.status === 401)
  const disabledLogin = await login(studentEmail)
  check('disabled account cannot sign in', disabledLogin.status === 403)
  const reenable = await request(`/api/admin/users/${studentCreate.data.record.userId}`, { cookie: adminCookie, method: 'PATCH', body: { status: 'ACTIVE' } })
  check('admin re-enables the account', reenable.status === 200)
  const selfDisable = await request(`/api/admin/users/${(await sql`select id from public.users where lower(email) = ${state.adminEmail}`)[0].id}`, { cookie: adminCookie, method: 'PATCH', body: { status: 'DISABLED' } })
  check('admin cannot disable themselves', selfDisable.status === 400)

  for (let attempt = 1; attempt <= 5; attempt += 1) await login(studentEmail, 'wrong-password')
  await sql`delete from public.auth_rate_limits where key = ${`login:email:${studentEmail.toLowerCase()}`}`
  for (let attempt = 1; attempt <= 5; attempt += 1) await login(studentEmail, 'wrong-password')
  const locked = await login(studentEmail)
  check('sixth failed attempt is locked out (429)', locked.status === 429, `${locked.status}`)
  const otherUnaffected = await login(lecturerEmail)
  check('lockout is per account, not global', otherUnaffected.status === 200)
  }

  const failed = results.filter((result) => !result.ok)
  console.log(`\n${results.length - failed.length}/${results.length} checks passed`)
  if (failed.length) process.exitCode = 1
} catch (cause) {
  console.error('\nSmoke run aborted:', cause instanceof Error ? cause.message : cause)
  process.exitCode = 1
} finally {
  await cleanup()
  await sql.end()
}
