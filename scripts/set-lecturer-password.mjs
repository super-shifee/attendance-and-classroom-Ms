import mongoose from 'mongoose'
import { hashPassword } from '../lib/password.ts'

const email = process.argv[2]?.trim().toLowerCase()
const password = process.env.LECTURER_PASSWORD ?? ''
const uri = process.env.MONGODB_URI?.trim()

if (!email || password.length < 12) {
  console.error('Usage: LECTURER_PASSWORD=<at least 12 characters> node --experimental-strip-types scripts/set-lecturer-password.mjs <lecturer-email>')
  process.exit(1)
}
if (!uri) {
  console.error('MONGODB_URI must be set.')
  process.exit(1)
}

await mongoose.connect(uri, { serverSelectionTimeoutMS: 8000 })
try {
  const passwordHash = await hashPassword(password)
  const result = await mongoose.connection.collection('users').updateOne(
    { email, role: 'LECTURER' },
    { $set: { passwordHash } },
    { collation: { locale: 'en', strength: 2 } },
  )
  if (result.matchedCount === 0) {
    console.error('No LECTURER user matches that email. Create the user record first.')
    process.exitCode = 1
  } else {
    console.log(`Password set for ${email}.`)
  }
} finally {
  await mongoose.disconnect()
}
