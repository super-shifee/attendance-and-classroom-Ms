import { randomBytes } from 'node:crypto'
import { FaceVerification, AttendanceSession, Course, QrToken, Student } from '@/lib/models'
import { error, hashToken, json, normalizeName, normalizeUgr, requireDb } from '@/lib/attendance-api'

export const runtime = 'nodejs'

function azureConfig() {
  const endpoint = process.env.AZURE_FACE_ENDPOINT?.replace(/\/$/, '')
  const key = process.env.AZURE_FACE_KEY
  const groupId = process.env.AZURE_FACE_PERSON_GROUP_ID
  if (!endpoint || !key || !groupId) return null
  return { endpoint, key, groupId }
}

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const config = azureConfig()
  if (!config) return error('Face verification is not configured. An authorized administrator must configure the Azure Face service.', 503)

  const form = await request.formData().catch(() => null)
  const image = form?.get('image')
  const token = form?.get('token')
  const fullName = form?.get('fullName')
  const ugr = form?.get('ugr')
  if (!(image instanceof File) || !token || !fullName || !ugr) return error('A captured image, name, registration number, and QR token are required.')
  if (image.size < 5_000 || image.size > 4_000_000) return error('The captured image is invalid or too large.')

  const normalizedUgr = normalizeUgr(String(ugr))
  const student = await Student.findOne({ ugr: normalizedUgr }).select('+azureFacePersonId').lean()
  if (!student || normalizeName(String(student.fullName)) !== normalizeName(String(fullName))) return error('The name does not match the registration number.', 403)
  if (!student.azureFacePersonId || !student.faceEnrolledAt) return error('Face enrollment is required before attendance verification. Please contact the authorized administrator.', 403)

  const qr = await QrToken.findOne({ tokenHash: hashToken(String(token)), revokedAt: null }).lean()
  if (!qr || qr.expiresAt <= new Date()) return error('Invalid or expired attendance QR token.', 410)
  const session = await AttendanceSession.findOne({ _id: qr.sessionId, status: 'OPEN', endsAt: { $gt: new Date() } }).lean()
  const course = await Course.findById(qr.courseId).lean()
  if (!session || !course || !course.studentIds.some((id: unknown) => String(id) === String(student._id))) return error('You are not eligible for this attendance session.', 403)

  const apiVersion = process.env.AZURE_FACE_API_VERSION || 'v1.2'
  const headers = { 'Ocp-Apim-Subscription-Key': config.key, 'Content-Type': 'application/octet-stream' }
  let faceId: string
  try {
    const detectResponse = await fetch(`${config.endpoint}/face/${apiVersion}/detect?returnFaceId=true&recognitionModel=recognition_04`, { method: 'POST', headers, body: await image.arrayBuffer(), signal: AbortSignal.timeout(12_000) })
    if (!detectResponse.ok) return error('Face verification service rejected the image.', 502)
    const detected = await detectResponse.json()
    if (!Array.isArray(detected) || detected.length !== 1 || typeof detected[0]?.faceId !== 'string') return error(detected?.length > 1 ? 'Only one face may be visible in the camera.' : 'No single usable face was detected. Center your face and try again.', 422)
    faceId = detected[0].faceId

    const verifyResponse = await fetch(`${config.endpoint}/face/${apiVersion}/verify`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': config.key, 'Content-Type': 'application/json' }, body: JSON.stringify({ faceId, personId: student.azureFacePersonId, personGroupId: config.groupId }), signal: AbortSignal.timeout(12_000) })
    if (!verifyResponse.ok) return error('Face verification service is temporarily unavailable.', 502)
    const result = await verifyResponse.json()
    if (result?.isIdentical !== true) return error('Face verification failed. Please try again.', 403)
  } catch (cause) {
    if (cause instanceof DOMException && cause.name === 'TimeoutError') return error('Face verification timed out. Please try again.', 504)
    return error('Face verification service is unavailable. Please try again.', 502)
  }

  const verificationToken = randomBytes(32).toString('base64url')
  await FaceVerification.create({ tokenHash: hashToken(verificationToken), studentId: student._id, sessionId: session._id, expiresAt: new Date(Date.now() + 2 * 60_000) })
  return json({ verified: true, verificationToken, message: 'Face verified successfully.' })
}
