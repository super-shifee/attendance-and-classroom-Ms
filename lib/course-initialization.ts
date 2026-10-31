import { Course, Lecturer } from '@/lib/models'

export const requiredCourses = [
  { code: 'OPERATING-SYSTEMS', name: 'Operating Systems' },
  { code: 'WEB-PROGRAMMING', name: 'Web Programming' },
  { code: 'JAVA-PROGRAMMING', name: 'Java Programming' },
  { code: 'SOFTWARE-ENGINEERING', name: 'Software Engineering' },
  { code: 'AUTOMATA-THEORY', name: 'Automata Theory' },
  { code: 'DATABASE-SYSTEMS', name: 'Database Systems' },
] as const

export async function ensureRequiredCourses() {
  const lecturer = await Lecturer.findOne().sort({ staffId: 1 }).select('_id').lean()
  if (!lecturer) return { created: 0, available: 0, reason: 'no_authorized_lecturer' as const }

  let created = 0
  for (const course of requiredCourses) {
    const result = await Course.updateOne(
      { code: course.code },
      { $setOnInsert: { ...course, lecturerId: lecturer._id, studentIds: [] } },
      { upsert: true },
    )
    if (result.upsertedCount) created += result.upsertedCount
  }

  return { created, available: await Course.countDocuments({ code: { $in: requiredCourses.map(({ code }) => code) } }) }
}
