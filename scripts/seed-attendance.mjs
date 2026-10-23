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

await mongoose.connect(uri, { bufferCommands: false })
try {
  const user = await User.findOneAndUpdate(
    { email: 'daniel.owusu@attendly.test' },
    { $setOnInsert: { name: 'Dr. Daniel Owusu', email: 'daniel.owusu@attendly.test', role: 'LECTURER' } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  )
  const lecturer = await Lecturer.findOneAndUpdate(
    { staffId: 'DAN001' },
    { $setOnInsert: { userId: user._id, fullName: 'Dr. Daniel Owusu', staffId: 'DAN001', campus: 'Main Campus' } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  )
  const classroom = await Classroom.findOneAndUpdate(
    { name: 'Room B204', campus: 'Main Campus' },
    { $setOnInsert: { name: 'Room B204', campus: 'Main Campus', latitude: 5.6037, longitude: -0.187, radiusMeters: 100 } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  )
  const course = await Course.findOneAndUpdate(
    { code: 'CS301' },
    { $setOnInsert: { code: 'CS301', name: 'Data Structures', lecturerId: lecturer._id, studentIds: [] } },
    { upsert: true, new: true, setDefaultsOnInsert: true, runValidators: true }
  )
  const counts = { users: await User.countDocuments(), lecturers: await Lecturer.countDocuments(), courses: await Course.countDocuments(), classrooms: await Classroom.countDocuments() }
  console.log(JSON.stringify({ database: mongoose.connection.name, records: { userId: String(user._id), lecturerId: String(lecturer._id), courseId: String(course._id), classroomId: String(classroom._id) }, counts }))
} finally {
  await mongoose.disconnect()
}
