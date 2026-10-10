import mongoose from 'mongoose'

const uri = process.env.MONGODB_URI
if (!uri) throw new Error('MONGODB_URI is not configured')

const base = { timestamps: true }
const userSchema = new mongoose.Schema({ name: String, email: String, role: String, passwordHash: String }, base)
const lecturerSchema = new mongoose.Schema({ userId: mongoose.Schema.Types.ObjectId, fullName: String, staffId: String, campus: String }, base)
const courseSchema = new mongoose.Schema({ code: String, name: String, lecturerId: mongoose.Schema.Types.ObjectId, studentIds: [mongoose.Schema.Types.ObjectId] }, base)
const classroomSchema = new mongoose.Schema({ name: String, campus: String, latitude: Number, longitude: Number, radiusMeters: Number }, base)
const User = mongoose.models.User || mongoose.model('User', userSchema)
const Lecturer = mongoose.models.Lecturer || mongoose.model('Lecturer', lecturerSchema)
const Course = mongoose.models.Course || mongoose.model('Course', courseSchema)
const Classroom = mongoose.models.Classroom || mongoose.model('Classroom', classroomSchema)

await mongoose.connect(uri, { bufferCommands: false })
const user = await User.findOneAndUpdate(
  { email: 'daniel.owusu@attendly.test' },
  { $setOnInsert: { name: 'Dr. Daniel Owusu', email: 'daniel.owusu@attendly.test', role: 'LECTURER' } },
  { upsert: true, new: true }
)
const lecturer = await Lecturer.findOneAndUpdate(
  { staffId: 'DAN001' },
  { $setOnInsert: { userId: user._id, fullName: 'Dr. Daniel Owusu', staffId: 'DAN001', campus: 'Main Campus' } },
  { upsert: true, new: true }
)
const classroom = await Classroom.findOneAndUpdate(
  { name: 'Room B204', campus: 'Main Campus' },
  { $setOnInsert: { name: 'Room B204', campus: 'Main Campus', latitude: 5.6037, longitude: -0.187, radiusMeters: 100 } },
  { upsert: true, new: true }
)
const course = await Course.findOneAndUpdate(
  { code: 'CS301' },
  { $setOnInsert: { code: 'CS301', name: 'Data Structures', lecturerId: lecturer._id, studentIds: [] } },
  { upsert: true, new: true }
)
console.log(JSON.stringify({ database: mongoose.connection.name, insertedOrFound: { userId: user._id, lecturerId: lecturer._id, courseId: course._id, classroomId: classroom._id }, counts: { users: await User.countDocuments(), lecturers: await Lecturer.countDocuments(), courses: await Course.countDocuments(), classrooms: await Classroom.countDocuments() } }))
await mongoose.disconnect()
