export type AttendanceSessionLite = {
  id: string
  courseId: string
  startsAt: string | Date
  expiresAt: string | Date
  status: string
}

export type AttendanceRecordLite = {
  studentId: string
  sessionId: string
  status: string
}

export type StudentAttendance = {
  held: number
  attended: number
  excused: number
  missed: number
  percentage: number | null
}

export function isFinalizedSession(session: Pick<AttendanceSessionLite, 'status' | 'expiresAt'>, now = Date.now()) {
  return session.status === 'CLOSED' || new Date(session.expiresAt).getTime() <= now
}

/**
 * Attendance % for one student: finalized sessions in scope are the denominator.
 * PRESENT and LATE count as attended; EXCUSED is excluded from both sides;
 * a missing record or ABSENT counts as missed.
 */
export function computeStudentAttendance(
  sessions: AttendanceSessionLite[],
  records: AttendanceRecordLite[],
  studentId: string,
  now = Date.now(),
): StudentAttendance {
  const finalized = sessions.filter((session) => isFinalizedSession(session, now))
  const statusBySession = new Map(
    records.filter((record) => record.studentId === studentId).map((record) => [record.sessionId, record.status]),
  )
  let attended = 0
  let excused = 0
  let missed = 0
  for (const session of finalized) {
    const status = statusBySession.get(session.id)
    if (status === 'EXCUSED') { excused += 1; continue }
    if (status === 'PRESENT' || status === 'LATE') attended += 1
    else missed += 1
  }
  const held = attended + missed
  return { held, attended, excused, missed, percentage: held ? Math.round((attended / held) * 100) : null }
}

export function attendanceTone(percentage: number | null) {
  if (percentage === null) return 'muted'
  if (percentage >= 85) return 'good'
  if (percentage >= 75) return 'ok'
  if (percentage >= 50) return 'warn'
  return 'bad'
}
