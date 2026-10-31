import { Lecturer, User } from '@/lib/models'

export const defaultLecturers = [
  { fullName: 'Mr. Abdi', staffId: 'ABDI001' },
  { fullName: 'Mr. Ahmed', staffId: 'AHMED001' },
  { fullName: 'Mr. Mohammed', staffId: 'MOHAMMED001' },
  { fullName: 'Mr. Ibrahim', staffId: 'IBRAHIM001' },
  { fullName: 'Mr. Hassan', staffId: 'HASSAN001' },
  { fullName: 'Mr. Yusuf', staffId: 'YUSUF001' },
  { fullName: 'Mr. Omar', staffId: 'OMAR001' },
] as const

export async function ensureDefaultLecturers() {
  let created = 0
  for (const lecturer of defaultLecturers) {
    const existing = await Lecturer.findOne({ $or: [{ staffId: lecturer.staffId }, { fullName: lecturer.fullName }] }).select('_id').lean()
    if (existing) continue

    const email = `${lecturer.staffId.toLowerCase()}@attendly.local`
    const user = await User.findOneAndUpdate(
      { email },
      { $setOnInsert: { name: lecturer.fullName, email, role: 'LECTURER' } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ).select('_id').lean()

    await Lecturer.updateOne(
      { staffId: lecturer.staffId },
      { $setOnInsert: { userId: user!._id, ...lecturer, campus: 'AU Woliso Campus' } },
      { upsert: true },
    )
    created += 1
  }

  return { created, available: await Lecturer.countDocuments({ staffId: { $in: defaultLecturers.map(({ staffId }) => staffId) } }) }
}
