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
  const user = await User.findOne({ email: 'daniel.lecturer@attendly.local' }) || await User.create({ name: 'Dr. Daniel', email: 'daniel.lecturer@attendly.local', role: 'LECTURER' })
  const lecturer = await Lecturer.findOne({ staffId: 'DAN001' }) || await Lecturer.create({ userId: user._id, fullName: 'Dr. Daniel', staffId: 'DAN001', campus: 'Main Campus' })
  const classroom = await Classroom.findOne({ name: '204', campus: 'Main Campus' }) || await Classroom.create({ name: '204', campus: 'Main Campus', latitude: 5.6037, longitude: -0.187, radiusMeters: 100 })
  const registeredCourses = [
    ['OPERATING-SYSTEM', 'Operating System'],
    ['JAVA-PROGRAMMING', 'Java Programming'],
    ['SOFTWARE-ENGINEERING', 'Software Engineering'],
    ['AUTOMATA', 'Automata'],
    ['MICROPROCESSOR', 'Microprocessor'],
    ['DATABASE', 'Database'],
    ['WEB-PROGRAMMING', 'Web Programming'],
  ]
  const courses = []
  for (const [code, name] of registeredCourses) {
    courses.push(await Course.findOneAndUpdate(
      { code },
      { $setOnInsert: { code, name, lecturerId: lecturer._id, studentIds: [] } },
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
  console.log(JSON.stringify({ database: mongoose.connection.name, records: { userId: String(user._id), lecturerId: String(lecturer._id), courseIds: courses.map((course) => String(course._id)), classroomId: String(classroom._id) }, counts }))
} finally {
  await mongoose.disconnect()
}
