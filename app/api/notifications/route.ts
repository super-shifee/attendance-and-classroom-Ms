import { NextResponse } from 'next/server'
import { z } from 'zod'
import { connectDb, Course, InAppNotification, Lecturer, Notification, SmsDelivery, Student } from '@/lib/models'
import { normalizeEthiopianPhone, sendSms, smsConfigured } from '@/lib/sms'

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
    await connectDb()
    const params = new URL(request.url).searchParams
    const studentId = params.get('studentId')
    const campaignId = params.get('campaignId')
    if (campaignId) {
      const campaign = await Notification.findById(campaignId).select('_id').lean()
      if (!campaign) return new Response(JSON.stringify({ error: 'Campaign not found.' }), { status: 404, headers: { 'content-type': 'application/json' } })
      const deliveries = await SmsDelivery.find({ campaignId }).sort({ createdAt: 1 }).lean()
      return NextResponse.json({ deliveries, configured: smsConfigured() })
    }
    if (studentId) {
      const notifications = await InAppNotification.find({ studentId }).sort({ createdAt: -1 }).limit(100).lean()
      return NextResponse.json({ notifications, configured: smsConfigured() })
    }
    const [notifications, courses, departments, students] = await Promise.all([
      Notification.find().sort({ createdAt: -1 }).limit(100).lean(),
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
    const input = requestSchema.parse(await request.json())
    if (!smsConfigured()) return NextResponse.json({ error: 'SMS gateway is not configured. Set SMS_PROVIDER, SMS_API_URL, SMS_API_TOKEN, and SMS_SENDER_ID on the server.' }, { status: 503 })
    await connectDb()
    let students: any[]
    if (input.testRecipient) {
      students = [{ _id: null, fullName: 'Test recipient', phoneNumber: input.testRecipient, phone: input.testRecipient }]
    } else if (input.recipientType === 'all') {
      students = await Student.find().select(studentProjection).lean()
    } else if (input.recipientType === 'department') {
      if (!input.department) return NextResponse.json({ error: 'Select a department.' }, { status: 400 })
      students = await Student.find({ department: input.department }).select(studentProjection).lean()
    } else if (input.recipientType === 'course') {
      if (!input.courseId) return NextResponse.json({ error: 'Select a course.' }, { status: 400 })
      students = await Student.find({ $or: [{ registeredCourseIds: input.courseId }, { _id: { $in: (await Course.findById(input.courseId).select('studentIds').lean())?.studentIds ?? [] } }] }).select(studentProjection).lean()
    } else {
      if (!input.studentIds.length) return NextResponse.json({ error: 'Select at least one student.' }, { status: 400 })
      students = await Student.find({ _id: { $in: input.studentIds } }).select(studentProjection).lean()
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

    const lecturer = input.courseId ? await Course.findById(input.courseId).populate('lecturerId', 'fullName').select('lecturerId').lean() : null
    const lecturerRecord = lecturer?.lecturerId as any
    const campaign = await Notification.create({ title: input.title, message: input.message, lecturerId: lecturerRecord?._id, recipientType: input.recipientType, department: input.department, courseId: input.courseId || undefined, totalRecipients: students.length, excludedRecipients: missing.length + (students.length - recipients.length - missing.length), successfulMessages: 0, failedMessages: 0, status: 'FAILED', initiatedBy: 'anonymous' })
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
