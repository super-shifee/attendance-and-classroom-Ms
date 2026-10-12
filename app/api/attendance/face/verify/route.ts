import { Course, QrToken, Student } from '@/lib/models'
import { error, faceVerificationToken, hashToken, json, requireDb } from '@/lib/attendance-api'
import { z } from 'zod'

const schema = z.object({ token: z.string().min(20), studentId: z.string().regex(/^[a-f\d]{24}$/i), image: z.string().regex(/^data:image\/(jpeg|png);base64,/, 'Capture a camera image') })

export async function POST(request: Request) {
  const unavailable = await requireDb()
  if (unavailable) return unavailable
  const endpoint = process.env.AZURE_FACE_ENDPOINT?.replace(/\/$/, '')
  const key = process.env.AZURE_FACE_KEY
  if (!endpoint || !key) return error('Face verification is not configured. An administrator must provide AZURE_FACE_ENDPOINT and AZURE_FACE_KEY.', 503)
  const parsed = schema.safeParse(await request.json())
  if (!parsed.success) return error('A valid camera capture is required')
  const student = await Student.findById(parsed.data.studentId).select('+azureFacePersonId').lean()
  if (!student?.azureFacePersonId) return error('This student has no enrolled reference face. Contact an administrator before submitting attendance.', 409)
  try {
    const image = Buffer.from(parsed.data.image.split(',')[1], 'base64')
    const detect = await fetch(`${endpoint}/face/v1.0/detect?returnFaceId=true&recognitionModel=recognition_04&detectionModel=detection_03`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/octet-stream' }, body: image })
    if (!detect.ok) return error('Face provider rejected the camera capture', 502)
    const faces = await detect.json() as Array<{ faceId?: string }>
    if (faces.length !== 1 || !faces[0]?.faceId) return error('Capture exactly one clear face and try again', 422)
    const verified = await fetch(`${endpoint}/face/v1.0/verify`, { method: 'POST', headers: { 'Ocp-Apim-Subscription-Key': key, 'Content-Type': 'application/json' }, body: JSON.stringify({ faceId: faces[0].faceId, personId: student.azureFacePersonId }) })
    if (!verified.ok) return error('Face provider verification failed', 502)
    const result = await verified.json() as { isIdentical?: boolean; confidence?: number }
    if (!result.isIdentical || (result.confidence ?? 0) < 0.75) return error('Face verification did not match the enrolled student', 403)
    const qr = await QrToken.findOne({ tokenHash: hashToken(parsed.data.token), revokedAt: null, usedAt: null }).lean()
    const course = qr ? await Course.findOne({ _id: qr.courseId, studentIds: student._id }).lean() : null
    if (!qr || !course || qr.expiresAt <= new Date()) return error('Invalid or expired attendance session', 410)
    return json({ verified: true, faceVerificationToken: faceVerificationToken(String(student._id), String(qr.sessionId)) })
  } catch { return error('Face verification service is unavailable', 503) }
}
