import assert from 'node:assert/strict'
import test from 'node:test'
import { createAttendanceCommitment } from '../lib/solana/commitment.ts'

const record = {
  _id: '665f12345678901234567890',
  studentId: '665f12345678901234567891',
  sessionId: '665f12345678901234567892',
  courseId: '665f12345678901234567893',
  status: 'PRESENT',
  checkInTime: '2026-11-29T10:30:00.000Z',
}

test('attendance commitments are deterministic and do not contain student identity fields', () => {
  const commitment = createAttendanceCommitment(record, 'a'.repeat(32))
  assert.equal(commitment.length, 32)
  assert.equal(commitment.toString('hex').length, 64)
  assert.deepEqual(commitment, createAttendanceCommitment(record, 'a'.repeat(32)))
  assert.equal(commitment.includes(Buffer.from('665f12345678901234567891')), false)
})

test('attendance commitments change when the secret or record changes', () => {
  const original = createAttendanceCommitment(record, 'a'.repeat(32))
  assert.notDeepEqual(original, createAttendanceCommitment(record, 'b'.repeat(32)))
  assert.notDeepEqual(original, createAttendanceCommitment({ ...record, status: 'LATE' }, 'a'.repeat(32)))
})

test('invalid check-in times are rejected', () => {
  assert.throws(() => createAttendanceCommitment({ ...record, checkInTime: 'not-a-date' }, 'a'.repeat(32)), /invalid check-in time/i)
})
