import mongoose from 'mongoose'

// This script is intentionally opt-in; it only creates records when an administrator runs it.
const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI is not configured')

const id = mongoose.Schema.Types.ObjectId
const base = { timestamps: true }
const User = mongoose.models.User || mongoose.model('User', new mongoose.Schema({ name: { type: String, required: true }, email: { type: String, required: true }, role: { type: String, enum: ['STUDENT', 'LECTURER', 'ADMIN'], required: true }, passwordHash: String }, base))
const Lecturer = mongoose.models.Lecturer || mongoose.model('Lecturer', new mongoose.Schema({ userId: { type: id, ref: 'User', required: true }, fullName: { type: String, required: true }, staffId: { type: String, required: true }, campus: { type: String, required: true } }, base))
const Course = mongoose.models.Course || mongoose.model('Course', new mongoose.Schema({ code: { type: String, required: true, uppercase: true }, name: { type: String, required: true }, lecturerId: { type: id, ref: 'Lecturer', required: true }, studentIds: [id] }, base))
const Classroom = mongoose.models.Classroom || mongoose.model('Classroom', new mongoose.Schema({ name: { type: String, required: true }, campus: { type: String, required: true }, latitude: { type: Number, required: true }, longitude: { type: Number, required: true }, radiusMeters: { type: Number, default: 100, min: 10 } }, base))
const Student = mongoose.models.Student || mongoose.model('Student', new mongoose.Schema({ fullName: { type: String, required: true }, ugr: { type: String, required: true }, registeredCourses: [String], registeredCourseIds: [id] }, base))

await mongoose.connect(uri, { bufferCommands: false })
try {
  const lecturers = await Lecturer.find().sort({ staffId: 1 })
  if (!lecturers.length) throw new Error('No authorized lecturer exists. Create a lecturer in Course Management before seeding courses.')
  const registeredCourses = [
    ['OPERATING-SYSTEMS', 'Operating Systems', 0],
    ['WEB-PROGRAMMING', 'Web Programming', 1],
    ['JAVA-PROGRAMMING', 'Java Programming', 2],
    ['SOFTWARE-ENGINEERING', 'Software Engineering', 3],
    ['AUTOMATA-THEORY', 'Automata Theory', 4],
    ['DATABASE-SYSTEMS', 'Database Systems', 5],
  ]
  const courses = []
  for (const [code, name, lecturerIndex] of registeredCourses) {
    courses.push(await Course.findOneAndUpdate(
      { code },
      { $set: { name, lecturerId: lecturers[lecturerIndex % lecturers.length]._id }, $setOnInsert: { studentIds: [] } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    ))
  }
  const courseByName = new Map(courses.map((course) => [course.name.trim().toLowerCase(), course]))
  const students = await Student.find({ registeredCourses: { $exists: true, $ne: [] } }).select('_id registeredCourses registeredCourseIds').lean()
  for (const student of students) {
    const enrolledCourses = (student.registeredCourses ?? []).map((name) => courseByName.get(String(name).trim().toLowerCase())).filter(Boolean)
    const courseIds = enrolledCourses.map((course) => course._id)
    if (!courseIds.length) continue
    await Student.updateOne({ _id: student._id }, { $addToSet: { registeredCourseIds: { $each: courseIds } } })
    await Course.updateMany({ _id: { $in: courseIds } }, { $addToSet: { studentIds: student._id } })
  }
  const counts = { users: await User.countDocuments(), lecturers: await Lecturer.countDocuments(), students: await Student.countDocuments(), courses: await Course.countDocuments(), classrooms: await Classroom.countDocuments() }
  console.log(JSON.stringify({ database: mongoose.connection.name, records: { courseIds: courses.map((course) => String(course._id)), lecturerIds: lecturers.map((lecturer) => String(lecturer._id)) }, counts }))
} finally {
  await mongoose.disconnect()
}
