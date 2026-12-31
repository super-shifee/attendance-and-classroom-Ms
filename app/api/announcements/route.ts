import { NextResponse } from 'next/server'
import { z } from 'zod'
import { getSql } from '@/lib/db'
import { isDenied, requireAnyApiActor, requireApiActor } from '@/lib/auth/guards'
import { canStaffViewCourse, loadCourseRef } from '@/lib/auth/scope'
import { pushConfigured, sendOneSignal } from '@/lib/onesignal'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

const MAX_RECIPIENTS = 500
const cleanText = (value: string) => value.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim()

const requestSchema = z.object({
  title: z.string().max(160).transform(cleanText).pipe(z.string().min(1).max(160)),
  message: z.string().max(2000).transform(cleanText).pipe(z.string().min(1).max(2000)),
  audience: z.enum(['course', 'department', 'all']).default('course'),
  courseId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
})

type Recipient = { userId: string; studentId: string | null; name: string; role: string; subscriptionId: string | null }

export async function GET() {
  const guard = await requireAnyApiActor()
  if (isDenied(guard)) return guard
  const actor = guard
  const sql = getSql()
  try {
    const rows = await sql`select i.id, i.campaign_id, i.title, i.message, i.lecturer_name, i.read_at, i.created_at,
        coalesce(author.name, i.lecturer_name, 'Attendly') as author_name, c.code as course_code, c.name as course_name
      from public.in_app_notifications i
      left join public.users author on author.id = i.author_user_id
      left join public.notifications n on n.id = i.campaign_id
      left join public.courses c on c.id = n.course_id
      where i.user_id = ${actor.user.id}${actor.student ? sql` or i.student_id = ${actor.student.id}` : sql``}
      order by i.created_at desc
      limit 100`
    return NextResponse.json({
      announcements: rows.map((row: any) => ({
        id: String(row.id),
        campaignId: String(row.campaign_id),
        title: row.title || 'Announcement',
        message: row.message,
        authorName: row.author_user_id ? row.author_name : row.lecturer_name || 'Attendly',
        courseCode: row.course_code ?? null,
        courseName: row.course_name ?? null,
        readAt: row.read_at ? new Date(row.read_at).toISOString() : null,
        createdAt: new Date(row.created_at).toISOString(),
      })),
    })
  } catch (cause) {
    console.error('[announcements] feed failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'Announcements could not be loaded.' }, { status: 503 })
  }
}

export async function POST(request: Request) {
  const guard = await requireApiActor(['LECTURER', 'HOD', 'ADMIN'])
  if (isDenied(guard)) return guard
  const actor = guard
  let body: unknown
  try { body = await request.json() } catch { return NextResponse.json({ error: 'Invalid request.' }, { status: 400 }) }
  const parsed = requestSchema.safeParse(body)
  if (!parsed.success) return NextResponse.json({ error: parsed.error.issues[0]?.message ?? 'Enter a title and message.' }, { status: 400 })
  const input = parsed.data
  const sql = getSql()

  try {
    let audience = input.audience
    let course: any = null
    let departmentId: string | null = null
    if (actor.user.role === 'LECTURER') {
      if (audience !== 'course') return NextResponse.json({ error: 'Lecturers can announce to their own courses.' }, { status: 403 })
      if (!actor.lecturer) return NextResponse.json({ error: 'No lecturer record is linked to this account.' }, { status: 403 })
    }
    if (actor.user.role === 'HOD') {
      if (!actor.departmentId) return NextResponse.json({ error: 'Your HOD account is not linked to a department.' }, { status: 403 })
      if (audience === 'all') return NextResponse.json({ error: 'HODs can announce to their department or its courses.' }, { status: 403 })
    }
    if (audience === 'course') {
      if (!input.courseId) return NextResponse.json({ error: 'Select a course.' }, { status: 400 })
      const courseRef = await loadCourseRef(sql, input.courseId)
      if (!courseRef) return NextResponse.json({ error: 'Course not found.' }, { status: 404 })
      if (!canStaffViewCourse(actor, courseRef)) return NextResponse.json({ error: 'You can only announce to courses you manage.' }, { status: 403 })
      course = courseRef
      departmentId = courseRef.department_id ?? null
    } else if (audience === 'department') {
      departmentId = actor.departmentId
      if (!departmentId) return NextResponse.json({ error: 'No department is linked to this account.' }, { status: 403 })
    }

    const [{ count: recent }] = await sql`select count(*)::int as count from public.notifications
      where initiated_by = ${`user:${actor.user.id}`} and created_at >= now() - interval '1 hour'`
    const [last] = await sql`select id from public.notifications
      where initiated_by = ${`user:${actor.user.id}`} and created_at >= now() - interval '1 minute' limit 1`
    if (last || recent >= 6) return NextResponse.json({ error: 'Rate limit reached. Wait a minute between announcements.' }, { status: 429 })

    let recipients: Recipient[] = []
    if (audience === 'course' && course) {
      recipients = (await sql`select u.id as user_id, s.id as student_id, s.full_name as name, 'STUDENT' as role,
            p.subscription_id
          from public.course_enrollments e
          join public.students s on s.id = e.student_id
          join public.users u on u.id = s.user_id
          left join public.student_push_subscriptions p on p.student_id = s.id
          where e.course_id = ${course.id} and u.status = 'ACTIVE'
          order by s.full_name asc`).map(toRecipient)
    } else if (audience === 'department') {
      recipients = (await sql`select u.id as user_id, null::text as student_id, u.name as name, u.role as role, null::text as subscription_id
          from public.users u
          where u.department_id = ${departmentId} and u.status = 'ACTIVE' and u.role in ('STUDENT', 'LECTURER', 'HOD')
          order by u.role asc, u.name asc`).map(toRecipient)
    } else if (audience === 'all') {
      recipients = (await sql`select u.id as user_id, null::text as student_id, u.name as name, u.role as role, null::text as subscription_id
          from public.users u where u.status = 'ACTIVE' order by u.role asc, u.name asc`).map(toRecipient)
    }
    if (!recipients.length) return NextResponse.json({ error: 'There is nobody to notify in that audience yet.' }, { status: 400 })
    if (recipients.length > MAX_RECIPIENTS) recipients = recipients.slice(0, MAX_RECIPIENTS)

    const lecturerId = course?.lecturer_id ?? actor.lecturer?.id ?? null
    const authorLabel = actor.lecturer?.fullName ?? actor.user.name

    const campaignId = await sql.begin(async (tx) => {
      const [campaign] = await tx`insert into public.notifications
        (title, message, channel, recipient_type, course_id, lecturer_id, department_id, total_recipients,
         status, initiated_by)
        values (${input.title}, ${input.message}, 'PUSH', ${audience}, ${course?.id ?? null}, ${lecturerId}, ${departmentId},
          ${recipients.length}, 'SENT', ${`user:${actor.user.id}`})
        returning id`
      await tx`insert into public.in_app_notifications ${tx(recipients.map((recipient) => ({
        campaign_id: campaign.id,
        student_id: recipient.studentId,
        user_id: recipient.userId,
        author_user_id: actor.user.id,
        title: input.title,
        message: input.message,
        lecturer_name: authorLabel,
      })), 'campaign_id', 'student_id', 'user_id', 'author_user_id', 'title', 'message', 'lecturer_name')}`
      return String(campaign.id)
    })

    let pushed = 0
    let pushFailed = 0
    const pushTargets = recipients.filter((recipient) => recipient.subscriptionId)
    if (pushConfigured() && pushTargets.length) {
      const results = await Promise.allSettled(pushTargets.map((target) =>
        sendOneSignal(target.subscriptionId!, input.title, input.message)))
      for (const result of results) {
        if (result.status === 'fulfilled' && result.value.ok) pushed += 1
        else pushFailed += 1
      }
      await sql`update public.notifications set push_successful_messages = ${pushed}, push_failed_messages = ${pushFailed}
        where id = ${campaignId}`.catch(() => undefined)
    }

    return NextResponse.json({ campaignId, delivered: recipients.length, pushed, title: input.title }, { status: 201 })
  } catch (cause) {
    console.error('[announcements] publish failed', cause instanceof Error ? cause.message : cause)
    return NextResponse.json({ error: 'The announcement could not be published.' }, { status: 500 })
  }
}

function toRecipient(row: any): Recipient {
  return {
    userId: String(row.user_id),
    studentId: row.student_id ? String(row.student_id) : null,
    name: row.name,
    role: row.role,
    subscriptionId: row.subscription_id ? String(row.subscription_id) : null,
  }
}
