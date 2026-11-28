import { createHmac } from 'node:crypto'

export type AttendanceCommitmentInput = {
  _id: unknown
  studentId: unknown
  sessionId: unknown
  courseId: unknown
  status: string
  checkInTime: Date | string
}

export function createAttendanceCommitment(record: AttendanceCommitmentInput, secret: string) {
  const checkedInAt = new Date(record.checkInTime)
  if (!Number.isFinite(checkedInAt.getTime())) throw new Error('Attendance record has an invalid check-in time.')

  const payload = JSON.stringify({
    version: 1,
    recordId: String(record._id),
    studentId: String(record.studentId),
    sessionId: String(record.sessionId),
    courseId: String(record.courseId),
    status: record.status,
    checkInTime: checkedInAt.toISOString(),
  })

  return createHmac('sha256', secret)
    .update('attendly:attendance-commitment:v1\n')
    .update(payload)
    .digest()
}
