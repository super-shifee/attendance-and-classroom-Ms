import { NextResponse } from 'next/server'
import { connectDb, Notification } from '@/lib/models'
import { Course, Student } from '@/lib/models'
import { normalizeEthiopianPhone, sendSms, smsConfigured } from '@/lib/sms'
import { z } from 'zod'

const requestSchema = z.object({ title: z.string().max(160).optional().default(''), message: z.string().trim().min(1).max(1000), recipientType: z.enum(['all', 'course', 'selected']), courseId: z.string().optional(), studentIds: z.array(z.string()).optional().default([]), testRecipient: z.string().optional() })

export async function GET() {
  try { await connectDb(); const notifications = await Notification.find().sort({ createdAt: -1 }).limit(100).lean(); return NextResponse.json({ notifications, configured: smsConfigured() }) }
  catch (error) { return NextResponse.json({ error: error instanceof Error ? error.message : 'Could not load notification history.' }, { status: 500 }) }
}

export async function POST(request: Request) {
  try {
    const input = requestSchema.parse(await request.json())
    if (!smsConfigured() && !input.testRecipient) return NextResponse.json({ error: 'SMS gateway is not configured. Set SMS_API_URL, SMS_API_TOKEN, and SMS_SENDER_ID before sending.' }, { status: 503 })
    await connectDb()
    let students: any[] = []
    if (input.testRecipient) students = [{ _id: 'test', fullName: 'Test recipient', phoneNumber: input.testRecipient }]
    else if (input.recipientType === 'all') students = await Student.find({}).select('_id fullName phoneNumber').lean()
    else if (input.recipientType === 'selected') students = await Student.find({ _id: { $in: input.studentIds } }).select('_id fullName phoneNumber').lean()
    else {
      if (!input.courseId) return NextResponse.json({ error: 'Select a course.' }, { status: 400 })
      const course = await Course.findById(input.courseId).select('studentIds').lean()
      students = course ? await Student.find({ _id: { $in: course.studentIds } }).select('_id fullName phoneNumber').lean() : []
    }
    const recipients = new Map<string, any>()
    for (const student of students) { const phone = normalizeEthiopianPhone(student.phoneNumber); if (phone) recipients.set(phone, { ...student, phone }) }
    const results = await Promise.all([...recipients.values()].map(async (student) => ({ studentId: student._id, phone: student.phone, ...(await sendSms(student.phone, input.message)) })))
    const successful = results.filter((result) => result.ok).length
    const notification = await Notification.create({ title: input.title, message: input.message, recipientType: input.recipientType, totalRecipients: results.length, excludedRecipients: students.length - results.length, successfulMessages: successful, failedMessages: results.length - successful, status: successful === results.length ? 'SUBMITTED' : successful ? 'PARTIAL' : 'FAILED', recipients: results, initiatedBy: 'lecturer' })
    return NextResponse.json({ notification, successful, failed: results.length - successful, excluded: students.length - results.length, configured: smsConfigured() })
  } catch (error) { const message = error instanceof z.ZodError ? error.issues[0]?.message : error instanceof Error ? error.message : 'Notification could not be sent.'; return NextResponse.json({ error: message }, { status: 400 }) }
}
