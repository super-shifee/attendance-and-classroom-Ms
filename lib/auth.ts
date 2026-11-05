import { betterAuth } from 'better-auth'
import { mongodbAdapter } from 'better-auth/adapters/mongodb'
import { MongoClient } from 'mongodb'

const mongoClient = new MongoClient(process.env.MONGODB_URI!)
const mongoDatabase = mongoClient.db()

const vercelOrigins = [
  'https://attendance-and-classroom-ms.vercel.app',
  'https://attendance-and-classroom-git-73eb37-supershifee-2113s-projects.vercel.app',
  'https://attendance-and-classroom-b52oerdk4-supershifee-2113s-projects.vercel.app',
  ...(process.env.VERCEL_URL ? [`https://${process.env.VERCEL_URL}`] : []),
  ...(process.env.VERCEL_PROJECT_PRODUCTION_URL ? [`https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`] : []),
]

const v0Origins = [
  process.env.V0_RUNTIME_URL,
  process.env.V0_DEV_APP_URL,
  process.env.V0_BUILD_URL,
  process.env.V0_SANDBOX_URL,
].filter((origin): origin is string => Boolean(origin))

const authBaseURL = process.env.BETTER_AUTH_URL
  ?? (process.env.VERCEL_PROJECT_PRODUCTION_URL ? `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}` : undefined)
  ?? (process.env.VERCEL_URL ? `https://${process.env.VERCEL_URL}` : undefined)
  ?? 'https://attendance-and-classroom-ms.vercel.app'

export const auth = betterAuth({
  database: mongodbAdapter(mongoDatabase, { transaction: false }),
  baseURL: authBaseURL,
  emailAndPassword: { enabled: true, autoSignIn: true, minPasswordLength: 6 },
  trustedOrigins: [
    'http://localhost:3000',
    ...(process.env.NODE_ENV === 'development' ? v0Origins : []),
    ...(process.env.NODE_ENV === 'production' ? vercelOrigins : []),
  ],
  session: { expiresIn: 60 * 60 * 24 * 7, updateAge: 60 * 60 * 24 },
  ...(process.env.NODE_ENV === 'development' ? { advanced: { defaultCookieAttributes: { sameSite: 'none' as const, secure: true } } } : {}),
})
