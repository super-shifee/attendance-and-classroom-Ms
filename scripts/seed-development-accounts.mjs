import mongoose from 'mongoose'
import { MongoClient } from 'mongodb'
import { betterAuth } from 'better-auth'
import { mongodbAdapter } from 'better-auth/adapters/mongodb'

const uri = process.env.MONGODB_URI?.trim()
if (!uri) throw new Error('MONGODB_URI is not configured')

const accounts = [
  { name: 'Development Student', email: 'student@ambou.edu', password: 'S12345', role: 'STUDENT', profile: { fullName: 'Development Student', ugr: 'DEV-STUDENT', campus: 'AU Woliso Campus' } },
  { name: 'Development Lecturer', email: 'lecturer@ambou.edu', password: 'L12345', role: 'LECTURER', profile: { fullName: 'Development Lecturer', staffId: 'DEV-LECTURER', campus: 'AU Woliso Campus' } },
  { name: 'Development Administrator', email: 'admin@ambou.edu', password: 'A12345', role: 'ADMIN' },
]

const mongoClient = new MongoClient(uri)
const auth = betterAuth({
  database: mongodbAdapter(mongoClient.db(), { transaction: false }),
  emailAndPassword: { enabled: true, autoSignIn: false, minPasswordLength: 6 },
})

const base = { timestamps: true }
const userSchema = new mongoose.Schema({ name: { type: String, required: true }, email: { type: String, required: true, unique: true }, role: { type: String, enum: ['STUDENT', 'LECTURER', 'ADMIN'], required: true }, passwordHash: String }, base)
const studentSchema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', unique: true, sparse: true }, fullName: { type: String, required: true }, ugr: { type: String, required: true, unique: true, uppercase: true }, campus: { type: String, required: true, default: 'AU Woliso Campus' } }, base)
const lecturerSchema = new mongoose.Schema({ userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true }, fullName: { type: String, required: true }, staffId: { type: String, required: true, unique: true }, campus: { type: String, required: true } }, base)
const User = mongoose.models.User || mongoose.model('User', userSchema)
const Student = mongoose.models.Student || mongoose.model('Student', studentSchema)
const Lecturer = mongoose.models.Lecturer || mongoose.model('Lecturer', lecturerSchema)

await mongoClient.connect()
await mongoose.connect(uri, { bufferCommands: false })
try {
  const results = []
  for (const account of accounts) {
    const existingAuthUser = await mongoClient.db().collection('user').findOne({ email: account.email })
    if (!existingAuthUser) {
      await auth.api.signUpEmail({ body: { name: account.name, email: account.email, password: account.password } })
    } else {
      const verification = await auth.api.signInEmail({ body: { email: account.email, password: account.password } })
      if (!verification?.user) throw new Error(`Existing Better Auth password does not match for ${account.email}`)
    }

    const user = await User.findOneAndUpdate(
      { email: account.email },
      { $set: { name: account.name, role: account.role }, $setOnInsert: { email: account.email } },
      { upsert: true, new: true, setDefaultsOnInsert: true },
    )

    if (account.role === 'STUDENT') {
      await Student.findOneAndUpdate({ userId: user._id }, { $set: { fullName: account.profile.fullName, ugr: account.profile.ugr, campus: account.profile.campus } }, { upsert: true, new: true, setDefaultsOnInsert: true })
    }
    if (account.role === 'LECTURER') {
      await Lecturer.findOneAndUpdate({ userId: user._id }, { $set: { fullName: account.profile.fullName, staffId: account.profile.staffId, campus: account.profile.campus } }, { upsert: true, new: true, setDefaultsOnInsert: true })
    }
    results.push({ email: account.email, role: account.role, status: existingAuthUser ? 'verified-existing' : 'created' })
  }
  console.log(JSON.stringify({ database: mongoose.connection.name, accounts: results }, null, 2))
} finally {
  await mongoose.disconnect()
  await mongoClient.close()
}
