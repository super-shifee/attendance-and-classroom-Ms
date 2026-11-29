'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import useSWR from 'swr'
import { Bell, ChevronDown, LoaderCircle, Search, Smartphone } from 'lucide-react'

type DeliveryChannel = 'SMS' | 'PUSH' | 'BOTH'
type Student = { _id: string; fullName: string; ugr: string; department?: string; pushSubscriptionId: string }
type RecipientResult = { studentName: string; ugr: string; smsStatus?: string; pushStatus?: string; error?: string }
type Course = { _id: string; code: string; name: string; lecturerName: string }
type Campaign = {
  _id: string
  title?: string
  message: string
  channel?: DeliveryChannel
  status: string
  createdAt: string
  totalRecipients: number
  courseName?: string
  lecturerName?: string
  smsSuccessfulMessages?: number
  smsQueuedMessages?: number
  smsSentMessages?: number
  smsDeliveredMessages?: number
  smsFailedMessages?: number
  smsTestMessages?: number
  pushSuccessfulMessages?: number
  pushQueuedMessages?: number
  pushFailedMessages?: number
  pushSkippedMessages?: number
  recipients?: Array<RecipientResult & { phone?: string }>
}
type ApiData = {
  notifications: Campaign[]
  courses: Course[]
  configured: boolean
  smsConfigurationMessage: string
  smsTestMode: boolean
  broadcastTestOnly: boolean
  pushConfigured: boolean
  pushConfigurationMessage: string
}
type CourseData = { course: Course; students: Student[] }
type CampaignData = { campaign: Campaign; results: RecipientResult[]; summary: string }
type ResultMessage = { tone: 'success' | 'error'; text: string; details?: RecipientResult[] }

const MAX_RECIPIENTS = 200
const EMPTY_STUDENTS: Student[] = []

async function fetcher(url: string) {
  const response = await fetch(url, { cache: 'no-store' })
  const data = await response.json()
  if (!response.ok) throw new Error(data.error || 'Could not load notification data.')
  return data
}

function campaignSummary(campaign: Campaign) {
  if ((campaign.smsTestMessages ?? 0) > 0) return `SMS test mode: ${campaign.smsTestMessages} template check(s) passed; no SMS was sent or charged. ${campaign.smsFailedMessages ?? 0} failed validation.`
  const sms = `SMS: ${campaign.smsSuccessfulMessages ?? 0} accepted, ${campaign.smsSentMessages ?? 0} sent, ${campaign.smsDeliveredMessages ?? 0} delivered, ${campaign.smsFailedMessages ?? 0} failed`
  const push = `Push: ${campaign.pushSuccessfulMessages ?? campaign.pushQueuedMessages ?? 0} accepted by OneSignal, ${campaign.pushFailedMessages ?? 0} failed, ${campaign.pushSkippedMessages ?? 0} without subscription`
  if (campaign.channel === 'PUSH') return `${push} · Campaign ${campaign.status.toLowerCase()}`
  if (campaign.channel === 'BOTH') return `${sms} · ${push} · Campaign ${campaign.status.toLowerCase()}`
  return `${sms} · Campaign ${campaign.status.toLowerCase()}`
}

export default function NotificationCenter() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [adminSecret, setAdminSecret] = useState('')
  const [broadcastTitle, setBroadcastTitle] = useState('')
  const [broadcastMessage, setBroadcastMessage] = useState('')
  const [broadcastBusy, setBroadcastBusy] = useState(false)
  const [className, setClassName] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [classStartTime, setClassStartTime] = useState('')
  const [channel, setChannel] = useState<DeliveryChannel>('SMS')
  const [courseId, setCourseId] = useState('')
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [subscriptionDrafts, setSubscriptionDrafts] = useState<Record<string, string>>({})
  const [busy, setBusy] = useState(false)
  const [savingMapping, setSavingMapping] = useState<string | null>(null)
  const [activeCampaignId, setActiveCampaignId] = useState('')
  const [pollStartedAt, setPollStartedAt] = useState(0)
  const [result, setResult] = useState<ResultMessage | null>(null)
  const requestKeyRef = useRef<{ fingerprint: string; id: string } | null>(null)

  const { data, error: dashboardError, mutate: refreshDashboard } = useSWR<ApiData>('/api/notifications', fetcher)
  const courseKey = courseId ? `/api/notifications?courseId=${encodeURIComponent(courseId)}` : null
  const { data: courseData, error: courseError, mutate: refreshCourse } = useSWR<CourseData>(courseKey, fetcher)
  const campaignKey = activeCampaignId ? `/api/notifications?campaignId=${encodeURIComponent(activeCampaignId)}` : null
  const { data: campaignData } = useSWR<CampaignData>(campaignKey, fetcher, {
    refreshInterval: activeCampaignId ? 5000 : 0,
    refreshWhenHidden: false,
  })

  const students = courseData?.students ?? EMPTY_STUDENTS
  const history = data?.notifications ?? []
  const configured = data?.configured ?? null
  const pushConfigured = data?.pushConfigured ?? null
  const pushConfigMessage = data?.pushConfigurationMessage || 'Configure the OneSignal server credentials before sending push notifications.'
  const smsConfigMessage = data?.smsConfigurationMessage || 'Configure SMSHUB_API_KEY on the server before sending SMS.'
  const smsTestMode = data?.smsTestMode === true
  const broadcastTestOnly = data?.broadcastTestOnly ?? true

  useEffect(() => {
    setSubscriptionDrafts(Object.fromEntries(students.map((student) => [student._id, student.pushSubscriptionId || ''])))
  }, [students])

  useEffect(() => {
    if (!campaignData?.campaign) return
    const campaign = campaignData.campaign
    const failed = (campaign.smsFailedMessages ?? 0) + (campaign.pushFailedMessages ?? 0)
    setResult({
      tone: failed ? 'error' : 'success',
      text: campaignSummary(campaign),
      details: campaignData.results,
    })
    const pushesResolved = campaignData.results.every((item) => !item.pushStatus || item.pushStatus !== 'PENDING')
    if (campaign.status === 'DELIVERED' || campaign.status === 'FAILED' || campaign.status === 'TEST_PASSED' || (campaign.channel === 'PUSH' && pushesResolved) || (pollStartedAt > 0 && Date.now() - pollStartedAt > 5 * 60 * 1000)) {
      setActiveCampaignId('')
    }
    void refreshDashboard()
  }, [campaignData, pollStartedAt, refreshDashboard])

  const visibleStudents = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    if (!term) return students
    return students.filter((student) => `${student.fullName} ${student.ugr} ${student.department || ''}`.toLocaleLowerCase().includes(term))
  }, [students, query])
  const selectedStudents = useMemo(() => students.filter((student) => selectedIds.includes(student._id)), [students, selectedIds])
  const selectedCourse = data?.courses.find((course) => course._id === courseId)
  const allVisibleSelected = visibleStudents.length > 0 && visibleStudents.every((student) => selectedIds.includes(student._id))
  const allStudentsSelected = students.length > 0 && selectedIds.length === students.length
  const pushSubscribers = students.filter((student) => student.pushSubscriptionId).length
  const needsSms = channel === 'SMS' || channel === 'BOTH'
  const needsPush = channel === 'PUSH' || channel === 'BOTH'
  const canSend = !busy && Boolean(adminSecret.trim()) && Boolean(courseId) && selectedIds.length > 0 && selectedIds.length <= MAX_RECIPIENTS && Boolean(title.trim()) && Boolean(message.trim()) && channel === 'SMS' && configured === true && (!broadcastTestOnly || smsTestMode || selectedIds.length === 1)
  const loadError = dashboardError || courseError

  function toggleStudent(id: string) {
    setSelectedIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id])
  }

  function toggleVisible() {
    setSelectedIds((current) => allVisibleSelected
      ? current.filter((id) => !visibleStudents.some((student) => student._id === id))
      : [...new Set([...current, ...visibleStudents.map((student) => student._id)])])
  }

  function toggleAll() {
    setSelectedIds(allStudentsSelected ? [] : students.map((student) => student._id))
  }

  async function saveSubscription(student: Student) {
    const subscriptionId = subscriptionDrafts[student._id]?.trim()
    if (!subscriptionId) return setResult({ tone: 'error', text: 'Enter the student’s OneSignal subscription ID before linking it.' })
    setSavingMapping(student._id)
    setResult(null)
    try {
      const response = await fetch('/api/notifications/subscriptions', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ studentId: student._id, subscriptionId }),
      })
      const responseData = await response.json()
      if (!response.ok) throw new Error(responseData.error || 'The subscription could not be linked.')
      setResult({ tone: 'success', text: `OneSignal subscription linked to ${student.fullName}.` })
      await refreshCourse()
      await refreshDashboard()
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error ? cause.message : 'The subscription could not be linked.' })
    } finally {
      setSavingMapping(null)
    }
  }

  async function unlinkSubscription(student: Student) {
    setSavingMapping(student._id)
    setResult(null)
    try {
      const response = await fetch(`/api/notifications/subscriptions?studentId=${encodeURIComponent(student._id)}`, { method: 'DELETE' })
      const responseData = await response.json()
      if (!response.ok) throw new Error(responseData.error || 'The subscription could not be unlinked.')
      setResult({ tone: 'success', text: `OneSignal subscription unlinked from ${student.fullName}.` })
      await refreshCourse()
      await refreshDashboard()
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error ? cause.message : 'The subscription could not be unlinked.' })
    } finally {
      setSavingMapping(null)
    }
  }

  async function submit() {
    if (!adminSecret.trim()) return setResult({ tone: 'error', text: 'Enter the notification admin secret configured on the server.' })
    if (channel !== 'SMS') return setResult({ tone: 'error', text: 'Course-targeted push is disabled until lecturer identity and course ownership are authenticated. Use the all-subscribers push panel.' })
    if (!courseId) return setResult({ tone: 'error', text: 'Select a course first.' })
    if (!selectedIds.length) return setResult({ tone: 'error', text: 'Select at least one student registered in this course.' })
    if (selectedIds.length > MAX_RECIPIENTS) return setResult({ tone: 'error', text: `Select no more than ${MAX_RECIPIENTS} students per campaign.` })
    if (!title.trim()) return setResult({ tone: 'error', text: 'Enter an announcement title.' })
    if (!message.trim()) return setResult({ tone: 'error', text: 'Write an announcement before sending.' })
    if (!configured) return setResult({ tone: 'error', text: smsConfigMessage })
    if (broadcastTestOnly && !smsTestMode && selectedIds.length !== 1) return setResult({ tone: 'error', text: 'Live test-only mode allows one SMS recipient at a time.' })

    const channelName = 'SMS'
    const confirmation = `Send ${channelName} to ${selectedIds.length} students in ${selectedCourse?.code || 'this course'}?${smsTestMode && needsSms ? ' SMS test mode is enabled; no SMS will be sent or charged.' : ''}`
    if (!window.confirm(confirmation)) return
    const payload = { courseId, title, message, channel, studentIds: selectedIds, className, roomNumber, classStartTime }
    const fingerprint = JSON.stringify(payload)
    const requestId = requestKeyRef.current?.fingerprint === fingerprint ? requestKeyRef.current.id : crypto.randomUUID()
    requestKeyRef.current = { fingerprint, id: requestId }

    setBusy(true)
    setResult(null)
    try {
      const response = await fetch('/api/notifications/send', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${adminSecret.trim()}` },
        body: JSON.stringify({ ...payload, requestId }),
      })
      const responseData = await response.json()
      if (!response.ok) throw new Error(responseData.error || 'The announcement could not be queued.')
      requestKeyRef.current = null
      setActiveCampaignId(responseData.campaign?._id || '')
      setPollStartedAt(Date.now())
      setResult({ tone: 'success', text: responseData.summary || 'Announcement queued for delivery.', details: responseData.results || [] })
      setSelectedIds([])
      setTitle('')
      setMessage('')
      setClassName('')
      setRoomNumber('')
      setClassStartTime('')
      await refreshDashboard()
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error ? cause.message : 'The announcement could not be queued.' })
    } finally {
      setBusy(false)
    }
  }

  async function sendPushToAll() {
    if (!adminSecret.trim()) return setResult({ tone: 'error', text: 'Enter the notification admin secret configured on the server.' })
    if (!broadcastTitle.trim() || !broadcastMessage.trim()) return setResult({ tone: 'error', text: 'Enter a title and message for the push notification.' })
    if (!pushConfigured) return setResult({ tone: 'error', text: pushConfigMessage })
    if (!window.confirm('Send this push notification to every subscribed student? Course-specific targeting is not available without authenticated lecturer identity.')) return

    setBroadcastBusy(true)
    setResult(null)
    try {
      const response = await fetch('/api/notifications/broadcast', {
        method: 'POST',
        headers: { 'content-type': 'application/json', authorization: `Bearer ${adminSecret.trim()}` },
        body: JSON.stringify({ title: broadcastTitle.trim(), message: broadcastMessage.trim() }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'OneSignal could not accept the notification.')
      setResult({ tone: 'success', text: `${data.message} Provider ID: ${data.providerId}` })
      setBroadcastTitle('')
      setBroadcastMessage('')
    } catch (cause) {
      setResult({ tone: 'error', text: cause instanceof Error ? cause.message : 'Push notification could not be sent.' })
    } finally {
      setBroadcastBusy(false)
    }
  }

  return <div className="space-y-6">
    <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
      <div className="mb-5"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">OneSignal · all subscribers</p><h2 className="mt-2 text-2xl font-bold">Send a push notification</h2><p className="mt-1 text-sm text-[#858698]">This sends to every OneSignal-subscribed user. It does not verify student UGRs or lecturer identity.</p></div>
      <label className="mb-4 block text-xs font-bold">Notification admin secret<input type="password" autoComplete="off" value={adminSecret} onChange={(event) => setAdminSecret(event.target.value)} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="Enter server-configured secret" /><span className="mt-1 block text-[10px] font-normal text-[#858698]">Sent only in a request header; held in this page&apos;s memory and never stored in browser storage.</span></label>
      <div className="grid gap-4 sm:grid-cols-2"><label className="text-xs font-bold">Title<input value={broadcastTitle} onChange={(event) => setBroadcastTitle(event.target.value)} maxLength={160} className="mt-2 h-11 w-full rounded-xl border px-3 text-sm font-normal" /></label><label className="text-xs font-bold">Message<input value={broadcastMessage} onChange={(event) => setBroadcastMessage(event.target.value)} maxLength={1000} className="mt-2 h-11 w-full rounded-xl border px-3 text-sm font-normal" /></label></div>
      {pushConfigured === false && <p role="status" className="mt-4 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]">{pushConfigMessage}</p>}
      <button type="button" onClick={sendPushToAll} disabled={broadcastBusy || !adminSecret.trim() || !broadcastTitle.trim() || !broadcastMessage.trim() || pushConfigured !== true} className="mt-4 flex min-h-11 items-center justify-center gap-2 rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-50">{broadcastBusy ? <><LoaderCircle className="animate-spin" size={16} /> Sending…</> : <><Bell size={16} /> Send to all subscribed students</>}</button>
    </section>
    <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
    <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
      <div className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Broadcast center</p><h2 className="mt-2 text-2xl font-bold">Send Notification to Students</h2><p className="mt-1 text-sm text-[#858698]">Choose students for SMS announcements. Push messages use the separate all-subscribers sender above.</p></div>
      {configured === false && needsSms && <div role="status" className="mb-4 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]"><b>SMSHub is not configured.</b><span className="mt-1 block text-xs">{smsConfigMessage}</span></div>}
      {pushConfigured === false && needsPush && <div role="status" className="mb-4 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]"><b>OneSignal is not configured.</b><span className="mt-1 block text-xs">{pushConfigMessage}</span></div>}
      {smsTestMode && <div role="status" className="mb-4 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"><b>SMS test mode is on.</b><span className="mt-1 block text-xs">Requests use SMSHub&apos;s validation endpoint; no carrier SMS is sent and no credits are charged.</span></div>}
      {broadcastTestOnly && <div role="status" className="mb-4 rounded-xl border border-violet-200 bg-violet-50 p-4 text-sm text-violet-900"><b>Live SMS safety restriction is on.</b><span className="mt-1 block text-xs">SMS is restricted to one message sent to TEST_PHONE_NUMBER. Push uses the separate admin-secret-protected all-subscribers sender above; course-specific push remains disabled until lecturer identity and course ownership are authenticated.</span></div>}
      {loadError && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError instanceof Error ? loadError.message : 'Could not load notification data.'}</div>}

      <label className="mb-4 block text-xs font-bold">Course<select value={courseId} onChange={(event) => { setCourseId(event.target.value); setSelectedIds([]); setQuery(''); setResult(null) }} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] bg-white px-3 text-sm font-normal outline-none focus:border-[#5046e5]"><option value="">Select a course</option>{(data?.courses || []).map((course) => <option value={course._id} key={course._id}>{course.code} · {course.name} — {course.lecturerName}</option>)}</select></label>

      <section aria-labelledby="recipient-list-title" className="rounded-xl border border-[#e8e9f1]">
        <div className="border-b border-[#e8e9f1] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 id="recipient-list-title" className="text-sm font-bold">Students registered in this course</h3><p className="mt-1 text-xs text-[#858698]">{selectedIds.length} selected of {students.length} · {pushSubscribers} linked push subscriptions</p></div><button type="button" onClick={toggleAll} disabled={!students.length} className="rounded-lg border border-[#e0e1ea] px-3 py-2 text-xs font-semibold text-[#5046e5] hover:bg-[#f7f6ff] disabled:opacity-50">{allStudentsSelected ? 'Clear selection' : 'Select all in course'}</button></div>
          <label className="relative mt-3 block"><span className="sr-only">Search students by name or UGR</span><Search className="absolute left-3 top-3 text-[#9295a5]" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name or UGR" className="h-10 w-full rounded-lg border border-[#e0e1ea] pl-9 pr-3 text-sm outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" /></label>
          <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#5d6172]"><input type="checkbox" checked={allVisibleSelected} onChange={toggleVisible} disabled={!visibleStudents.length} className="size-4 accent-[#5046e5]" /> Select all visible ({visibleStudents.length})</label>
        </div>
        <div className="max-h-[420px] overflow-auto">
          {!courseId ? <div role="status" className="p-8 text-center text-sm text-[#858698]">Select a course to view its registered students.</div> : courseError ? <div role="alert" className="p-8 text-center text-sm text-red-700">{courseError.message}</div> : !courseData ? <div role="status" className="p-8 text-center text-sm text-[#858698]">Loading enrolled students…</div> : visibleStudents.length === 0 ? <div className="p-8 text-center text-sm text-[#858698]">No students are registered in this course.</div> : <div className="divide-y divide-[#f0f1f5]">{visibleStudents.map((student) => <article key={student._id} className="p-3 sm:p-4">
            <div className="flex items-start gap-3"><input aria-label={`Select ${student.fullName}`} type="checkbox" checked={selectedIds.includes(student._id)} onChange={() => toggleStudent(student._id)} className="mt-1 size-4 shrink-0 accent-[#5046e5]" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#25283b]">{student.fullName}</p><p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-[#777b8c]"><span>UGR: {student.ugr}</span>{student.department && <span>{student.department}</span>}</p><div className="mt-2 flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor={`push-id-${student._id}`}>OneSignal subscription ID for {student.fullName}</label><input id={`push-id-${student._id}`} value={subscriptionDrafts[student._id] ?? ''} onChange={(event) => { setSubscriptionDrafts((current) => ({ ...current, [student._id]: event.target.value })); if (result?.text === 'Enter the student’s OneSignal subscription ID before linking it.') setResult(null) }} placeholder="OneSignal subscription ID (optional)" className="h-8 min-w-0 flex-1 rounded-md border border-[#e4e5ed] px-2 text-[11px] outline-none focus:border-[#5046e5] sm:min-w-72" /><button type="button" onClick={() => saveSubscription(student)} disabled={savingMapping === student._id} className="h-8 rounded-md border border-[#e4e5ed] px-2.5 text-[11px] font-semibold text-[#5046e5] hover:bg-[#f7f6ff] disabled:opacity-50">{savingMapping === student._id ? 'Saving…' : 'Link push ID'}</button>{student.pushSubscriptionId && <button type="button" onClick={() => unlinkSubscription(student)} disabled={savingMapping === student._id} className="h-8 rounded-md px-2 text-[11px] text-[#777b8c] hover:bg-slate-50">Unlink</button>}</div></div></div>
          </article>)}</div>}
        </div>
        <p className="border-t border-[#e8e9f1] bg-slate-50 px-4 py-2 text-[10px] leading-relaxed text-[#777b8c]">Phone numbers are read from MongoDB only when sending and are not included in this course roster response. Push IDs are optional for SMS.</p>
      </section>

      <div className="mt-6 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-bold">Announcement title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="e.g. Web Development Class Starting!" /></label>
          <label className="text-xs font-bold">Delivery method<select value={channel} onChange={(event) => setChannel(event.target.value as DeliveryChannel)} className="mt-2 w-full rounded-xl border bg-white px-3 py-3 text-sm font-normal"><option value="SMS">SMS · SMSHub</option><option value="PUSH" disabled>OneSignal Push (course targeting unavailable)</option><option value="BOTH" disabled>SMS and Push (course targeting unavailable)</option></select></label>
        </div>
        <label className="text-xs font-bold">Announcement<textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} className="mt-2 min-h-28 w-full resize-y rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="Dear students, your class is starting now. Please come to the lab." /><span className="mt-1 block text-right text-[10px] font-normal text-[#999baa]">{message.length}/1000</span></label>
        <div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-bold">Class name<input value={className} onChange={(event) => setClassName(event.target.value)} maxLength={120} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" placeholder="Optional" /></label><label className="text-xs font-bold">Room number<input value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} maxLength={80} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" placeholder="Optional" /></label><label className="text-xs font-bold">Class start time<input type="time" value={classStartTime} onChange={(event) => setClassStartTime(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" /></label></div>
        <div className="rounded-xl bg-[#f7f8fc] p-4"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#858698]">Preview · {selectedIds.length} selected · {channel === 'BOTH' ? 'SMS + Push' : channel}</p><p className="mt-2 font-semibold text-sm text-[#1d1d32]">{title || 'Announcement title'}</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#55566a]">{message || 'Your announcement preview will appear here.'}</p>{(className || roomNumber || classStartTime) && <p className="mt-2 text-xs text-[#777b8c]">{[className, roomNumber && `Room ${roomNumber}`, classStartTime && `Starts ${classStartTime}`].filter(Boolean).join(' · ')}</p>}</div>
        {result && <div role={result.tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 text-sm ${result.tone === 'success' ? 'border-[#bde8d7] bg-[#effbf6] text-[#187451]' : 'border-[#f0c7c7] bg-[#fff3f3] text-[#a33b3b]'}`}><p>{result.text}</p>{result.details && <ul className="mt-3 max-h-48 overflow-auto border-t border-current/10 pt-2 text-xs">{result.details.map((item, index) => <li key={`${item.ugr}-${index}`} className="flex flex-wrap justify-between gap-x-4 py-1"><span>{item.studentName} · {item.ugr}</span><span>{item.smsStatus && `SMS ${item.smsStatus}`}{item.smsStatus && item.pushStatus && ' · '}{item.pushStatus && `Push ${item.pushStatus}`}{item.error ? ` · ${item.error}` : ''}</span></li>)}</ul>}</div>}
        <button type="button" disabled={!canSend} onClick={submit} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><LoaderCircle className="animate-spin" size={16} /> Queuing…</> : channel === 'SMS' ? <><Smartphone size={16} /> Send SMS</> : <><Bell size={16} /> {channel === 'BOTH' ? 'Send SMS + Push' : 'Send Push'}</>}</button>
        {selectedIds.length > MAX_RECIPIENTS && <p role="alert" className="text-xs text-red-700">Maximum {MAX_RECIPIENTS} recipients per campaign.</p>}
        <p className="text-[10px] leading-relaxed text-[#9295a5]">SMS status “Queued” means SMSHub accepted the request; “Sent” means accepted by the carrier. “Delivered” appears only when the provider reports a handset receipt. Safaricom does not currently provide handset delivery reports.</p>
      </div>
    </section>

    <aside className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">History</p><h2 className="mt-2 text-xl font-bold">Notification history</h2></div><button type="button" className="text-xs font-bold text-[#5046e5]" onClick={() => refreshDashboard()}>Refresh</button></div><div className="mt-5 flex flex-col gap-3">{history.length === 0 ? <p className="text-sm text-[#858698]">No campaigns have been sent.</p> : history.map((campaign) => <details key={campaign._id} className="rounded-xl border p-3"><summary className="cursor-pointer list-none"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><b className="block truncate text-sm">{campaign.title || 'Academic announcement'}</b><p className="mt-1 line-clamp-2 text-xs text-[#858698]">{campaign.message}</p></div><ChevronDown size={16} className="mt-1 shrink-0 text-[#777b8c]" /></div><div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]"><span className={`rounded-md px-2 py-1 font-bold ${campaign.channel === 'PUSH' ? 'bg-violet-50 text-violet-700' : campaign.channel === 'BOTH' ? 'bg-emerald-50 text-emerald-700' : 'bg-blue-50 text-blue-700'}`}>{campaign.channel ?? 'SMS'}</span><span className="font-bold text-[#45495c]">{campaign.status}</span><span className="text-[#858698]">SMS {campaign.smsSuccessfulMessages ?? 0} accepted · {campaign.smsSentMessages ?? 0} sent · {campaign.smsDeliveredMessages ?? 0} delivered · {campaign.smsFailedMessages ?? 0} failed</span><span className="text-[#858698]">Push {campaign.pushSuccessfulMessages ?? campaign.pushQueuedMessages ?? 0} accepted · {campaign.pushFailedMessages ?? 0} failed · {campaign.pushSkippedMessages ?? 0} without subscription</span></div><p className="mt-2 text-[10px] text-[#858698]">{campaign.courseName || 'Course unavailable'} · {campaign.lecturerName || 'Course lecturer'} · {campaign.totalRecipients} recipient(s) · {new Date(campaign.createdAt).toLocaleString()}</p></summary><ul className="mt-3 border-t pt-2 text-xs">{campaign.recipients?.length ? campaign.recipients.map((recipient, index) => <li key={`${recipient.ugr}-${index}`} className="border-b py-2 last:border-0"><p className="font-semibold text-[#393c4f]">{recipient.studentName} · {recipient.ugr}</p><p className="mt-0.5 text-[10px] text-[#858698]">SMS {recipient.smsStatus || '—'} · Push {recipient.pushStatus || '—'}{recipient.error ? ` · ${recipient.error}` : ''}</p></li>) : <li className="py-2 text-[#858698]">No recipient detail.</li>}</ul></details>)}</div></aside>
    </div>
  </div>
}
