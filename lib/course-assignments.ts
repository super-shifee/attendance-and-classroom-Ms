import { Course, Lecturer } from '@/lib/models'

export async function ensureCourseAssignments() {
  const ahmed = await Lecturer.findOne({ staffId: 'AHMED001' }).select('_id').lean()
  const automata = await Course.findOne({ code: 'AUTOMATA-THEORY' }).select('_id lecturerId').lean()
  if (ahmed && automata && String(automata.lecturerId) !== String(ahmed._id)) {
    await Course.updateOne({ _id: automata._id }, { $set: { lecturerId: ahmed._id } })
  }
}
