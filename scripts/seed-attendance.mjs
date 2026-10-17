import mongoose from 'mongoose'

const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI is not configured')

const base = { timestamps: true }
const userSchema = new mongoose.Schema({ name: String, email: String, role: String, passwordHash: String }, base)
const studentSchema = new mongoose.Schema({ userId: mongoose.Schema.Types.ObjectId, fullName: String, ugr: String, department: String, campus: String }, base)
const lecturerSchema = new mongoose.Schema({ userId: mongoose.Schema.Types.ObjectId, fullName: String, staffId: String, campus: String }, base)
const courseSchema = new mongoose.Schema({ code: String, name: String, lecturerId: mongoose.Schema.Types.ObjectId, studentIds: [mongoose.Schema.Types.ObjectId] }, base)
const classroomSchema = new mongoose.Schema({ name: String, campus: String, latitude: Number, longitude: Number, radiusMeters: Number }, base)
const User = mongoose.models.User || mongoose.model('User', userSchema)
const Student = mongoose.models.Student || mongoose.model('Student', studentSchema)
const Lecturer = mongoose.models.Lecturer || mongoose.model('Lecturer', lecturerSchema)
const Course = mongoose.models.Course || mongoose.model('Course', courseSchema)
const Classroom = mongoose.models.Classroom || mongoose.model('Classroom', classroomSchema)

await mongoose.connect(uri, { bufferCommands: false })

const user = await User.findOneAndUpdate(
  { email: 'daniel.owusu@attendly.test' },
  { $set: { name: 'Dr. Daniel Owusu', role: 'LECTURER' } },
  { upsert: true, new: true, setDefaultsOnInsert: true },
)
const lecturer = await Lecturer.findOneAndUpdate(
  { staffId: 'DAN001' },
  { $set: { userId: user._id, fullName: 'Dr. Daniel Owusu', campus: 'Main Campus' } },
  { upsert: true, new: true, setDefaultsOnInsert: true },
)
const classroom = await Classroom.findOneAndUpdate(
  { name: 'Room B204', campus: 'Main Campus' },
  { $set: { latitude: 5.6037, longitude: -0.187, radiusMeters: 100 } },
  { upsert: true, new: true, setDefaultsOnInsert: true },
)
const studentSpecs = [
  ['ama.mensah@attendly.test', 'Ama Mensah', 'UGR/21/0412'],
  ['kwame.asante@attendly.test', 'Kwame Asante', 'UGR/22/1184'],
]
const students = await Promise.all(studentSpecs.map(async ([email, fullName, ugr]) => {
  const studentUser = await User.findOneAndUpdate(
    { email },
    { $set: { name: fullName, role: 'STUDENT' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
  return Student.findOneAndUpdate(
    { ugr },
    { $set: { userId: studentUser._id, fullName, department: 'Computer Science', campus: 'Main Campus' } },
    { upsert: true, new: true, setDefaultsOnInsert: true },
  )
}))
const course = await Course.findOneAndUpdate(
  { code: 'CS301' },
  { $set: { name: 'Data Structures', lecturerId: lecturer._id, studentIds: students.map((student) => student._id) } },
  { upsert: true, new: true, setDefaultsOnInsert: true },
)

console.log(JSON.stringify({
  database: mongoose.connection.name,
  records: { userId: user._id, lecturerId: lecturer._id, courseId: course._id, classroomId: classroom._id, studentIds: students.map((student) => student._id) },
  counts: {
    users: await User.countDocuments(), students: await Student.countDocuments(), lecturers: await Lecturer.countDocuments(),
    courses: await Course.countDocuments(), classrooms: await Classroom.countDocuments(),
  },
}, null, 2))
await mongoose.disconnect()
