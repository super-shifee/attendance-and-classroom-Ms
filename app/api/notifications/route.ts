import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, Course, InAppNotification, Lecturer, Notification, SmsDelivery, Student } from '@/lib/models'
import { normalizeEthiopianPhone, sendSms, smsConfigured } from '@/lib/sms'
import { requireRole } from '@/lib/authorization'

const requestSchema = z.object({
  title: z.string().trim().max(160).optional().default(''),
  message: z.string().trim().min(1).max(1000),
  recipientType: z.enum(['all', 'department', 'course', 'individual', 'selected']),
  department: z.string().trim().max(120).optional(),
  courseId: z.string().optional(),
  studentIds: z.array(z.string()).max(5000).optional().default([]),
  testRecipient: z.string().optional(),
})

const studentProjection = '_id fullName ugr phoneNumber phone department'

export async function GET(request: Request) {
  try {
    const access = await requireRole(['LECTURER', 'ADMIN', 'STUDENT'])
    if (access.error) return access.error
    await connectDb()
    const params = new URL(request.url).searchParams
    const requestedStudentId = params.get('studentId')
    const campaignId = params.get('campaignId')
    const actor = access.actor
    const studentId = requestedStudentId === 'me' && actor.student ? String(actor.student._id) : requestedStudentId
    if (actor.user.role === 'STUDENT' && (!actor.student || (studentId && String(actor.student._id) !== studentId) || (!studentId || campaignId))) return new Response(JSON.stringify({ error: 'You are not authorized to view these notifications.' }), { status: 403, headers: { 'content-type': 'application/json' } })
    if (campaignId) {
      const campaignQuery = actor.user.role === 'LECTURER' ? { _id: campaignId, lecturerId: actor.lecturer?._id } : { _id: campaignId }
      const campaign = await Notification.findOne(campaignQuery).select('_id').lean()
      if (!campaign) return new Response(JSON.stringify({ error: 'Campaign not found.' }), { status: 404, headers: { 'content-type': 'application/json' } })
      const deliveries = await SmsDelivery.find({ campaignId }).sort({ createdAt: 1 }).lean()
      return NextResponse.json({ deliveries, configured: smsConfigured() })
    }
    if (studentId) {
      const notifications = await InAppNotification.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean()
      return NextResponse.json({ notifications, configured: smsConfigured() })
    }
    const historyQuery = actor.user.role === 'LECTURER' ? { lecturerId: actor.lecturer?._id } : {}
    const [notifications, courses, departments, students] = await Promise.all([
      Notification.find(historyQuery).sort({ createdAt: -1 }).limit(100).lean(),
      Course.find({ code: { $not: /^(CS)?301$/i }, name: { $not: /^data structures?$/i } }).select('_id code name').sort({ name: 1 }).lean(),
      Student.distinct('department'),
      Student.find().select('_id fullName ugr department').sort({ fullName: 1 }).lean(),
    ])
    return NextResponse.json({ notifications, configured: smsConfigured(), courses, departments: departments.filter(Boolean), students })
  } catch (error) {
    return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load notification data.' }, { status: 500 })
  }
}

export async function POST(request: Request) {
  try {
    const access = await requireRole(['LECTURER'])
    if (access.error) return access.error
    const input = requestSchema.parse(await request.json())
    if (!smsConfigured()) return NextResponse.json({ error: 'SMS gateway is not configured. Set SMS_PROVIDER, SMS_API_URL, SMS_API_TOKEN, and SMS_SENDER_ID on the server.' }, { status: 503 })
    await connectDb()
    if (!access.actor.lecturer) return new Response(JSON.stringify({ error: 'Lecturer profile is not configured.' }), { status: 403, headers: { 'content-type': 'application/json' } })
    const ownedCourseIds = await Course.find({ lecturerId: access.actor.lecturer._id }).distinct('_id')
    const lecturerStudentScope = { $or: [{ registeredCourseIds: { $in: ownedCourseIds } }, { _id: { $in: await Course.find({ _id: { $in: ownedCourseIds } }).distinct('studentIds') } }] }

    let students: any[]
    if (input.testRecipient) {
      students = [{ _id: null, fullName: 'Test recipient', phoneNumber: input.testRecipient, phone: input.testRecipient }]
    } else if (input.recipientType === 'all') {
      students = await Student.find(lecturerStudentScope).select(studentProjection).lean()
    } else if (input.recipientType === 'department') {
      if (!input.department) return NextResponse.json({ error: 'Select a department.' }, { status: 400 })
      students = await Student.find({ $and: [{ department: input.department }, lecturerStudentScope] }).select(studentProjection).lean()
    } else if (input.recipientType === 'course') {
      if (!input.courseId) return NextResponse.json({ error: 'Select a course.' }, { status: 400 })
      students = await Student.find({ $or: [{ registeredCourseIds: input.courseId }, { _id: { $in: (await Course.findOne({ _id: input.courseId, lecturerId: access.actor.lecturer._id }).select('studentIds').lean())?.studentIds ?? [] } }] }).select(studentProjection).lean()
    } else {
      if (!input.studentIds.length) return NextResponse.json({ error: 'Select at least one student.' }, { status: 400 })
      students = await Student.find({ $and: [{ _id: { $in: input.studentIds } }, lecturerStudentScope] }).select(studentProjection).lean()
    }

    if (!students.length) return NextResponse.json({ error: 'No students matched the selected recipients.' }, { status: 404 })
    const unique = new Map<string, any>()
    const missing: any[] = []
    for (const student of students) {
      const phone = normalizeEthiopianPhone(student.phoneNumber || student.phone)
      if (!phone) { missing.push(student); continue }
      if (!unique.has(phone)) unique.set(phone, { ...student, phone })
    }
    const recipients = [...unique.values()]
    if (!recipients.length) return NextResponse.json({ error: 'No eligible students have a valid registered phone number.' }, { status: 422 })

    const lecturer = await Lecturer.findById(access.actor.lecturer._id).select('fullName').lean()
    const campaign = await Notification.create({ title: input.title, message: input.message, lecturerId: access.actor.lecturer._id, recipientType: input.recipientType, department: input.department, courseId: input.courseId || undefined, totalRecipients: students.length, excludedRecipients: missing.length + (students.length - recipients.length - missing.length), successfulMessages: 0, failedMessages: 0, status: 'FAILED', initiatedBy: String(access.actor.user._id) })
    const results = await Promise.all(recipients.map(async (student) => ({ student, result: await sendSms(student.phone, input.message) })))
    const deliveryDocs = results.map(({ student, result }) => ({ campaignId: campaign._id, studentId: student._id || undefined, recipientPhone: student.phone, message: input.message, providerMessageId: result.providerId, status: result.ok ? 'ACCEPTED' : 'FAILED', errorMessage: result.error, sentAt: new Date() }))
    await SmsDelivery.insertMany(deliveryDocs)
    await InAppNotification.insertMany(students.filter((student) => student._id).map((student) => ({ campaignId: campaign._id, studentId: student._id, title: input.title, message: input.message, lecturerName: lecturer?.fullName || 'Attendly Lecturer' })))
    const successful = results.filter(({ result }) => result.ok).length
    const failed = results.length - successful
    const status = successful === results.length ? 'SUBMITTED' : successful ? 'PARTIAL' : 'FAILED'
    const updated = await Notification.findByIdAndUpdate(campaign._id, { successfulMessages: successful, failedMessages: failed, status, recipients: results.map(({ student, result }) => ({ studentId: student._id, phone: student.phone, ok: result.ok, providerId: result.providerId, error: result.error })) }, { new: true }).lean()
    return NextResponse.json({ notification: updated, total: students.length, valid: recipients.length, successful, failed, excluded: students.length - recipients.length })
  } catch (error) {
    const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Notification could not be sent.'
    return NextResponse.json({ error: message }, { status: 400 })
  }
}
