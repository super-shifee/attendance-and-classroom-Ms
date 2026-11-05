'use client'

import { useEffect, useMemo, useState } from 'react'

type Option = { _id: string; name: string; code?: string; fullName?: string; ugr?: string; department?: string }
type Campaign = { _id: string; title?: string; message: string; recipientType: string; totalRecipients: number; successfulMessages: number; failedMessages: number; excludedRecipients: number; status: string; createdAt: string }

export default function NotificationCenter() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [recipientType, setRecipientType] = useState('all')
  const [department, setDepartment] = useState('')
  const [courseId, setCourseId] = useState('')
  const [studentIds, setStudentIds] = useState<string[]>([])
  const [testRecipient, setTestRecipient] = useState('')
  const [courses, setCourses] = useState<Option[]>([])
  const [departments, setDepartments] = useState<string[]>([])
  const [students, setStudents] = useState<Option[]>([])
  const [history, setHistory] = useState<Campaign[]>([])
  const [configured, setConfigured] = useState(false)
  const [busy, setBusy] = useState(false)
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string } | null>(null)

  async function loadData() {
    const response = await fetch('/api/notifications', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not load notification data.')
    setHistory(data.notifications || [])
    setCourses(data.courses || [])
    setDepartments(data.departments || [])
    setStudents(data.students || [])
    setConfigured(Boolean(data.configured))
  }
  useEffect(() => { loadData().catch((error) => setResult({ tone: 'error', text: error.message })) }, [])

  const recipientSummary = useMemo(() => {
    if (testRecipient) return 'one test recipient'
    if (recipientType === 'all') return 'all eligible students'
    if (recipientType === 'department') return department ? `students in ${department}` : 'students in the selected department'
    if (recipientType === 'course') return courseId ? 'students in the selected course' : 'students in the selected course'
    return `${studentIds.length || 'selected'} individual students`
  }, [department, courseId, recipientType, studentIds.length, testRecipient])

  function toggleStudent(id: string) { setStudentIds((current) => current.includes(id) ? current.filter((item) => item !== id) : [...current, id]) }
  async function submit() {
    if (!message.trim()) return setResult({ tone: 'error', text: 'Write a message before sending.' })
    if (!configured) return setResult({ tone: 'error', text: 'SMS gateway is not configured. Add AFRICAS_TALKING_USERNAME, AFRICAS_TALKING_API_KEY, and AFRICAS_TALKING_SENDER_ID on the server.' })
    const confirmed = window.confirm(`You are about to send this notification to ${recipientSummary}. Continue?`)
    if (!confirmed) return
    setBusy(true); setResult(null)
    try {
      const response = await fetch('/api/notifications', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ title, message, recipientType, department: department || undefined, courseId: courseId || undefined, studentIds, testRecipient: testRecipient || undefined }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Notification could not be sent.')
      setResult({ tone: data.failed ? 'error' : 'success', text: `Campaign complete: ${data.total} selected; ${data.successful} accepted by Africa’s Talking, ${data.failed} failed, ${data.excluded} missing or invalid phone numbers.` })
      setHistory((items) => [data.notification, ...items])
      setMessage(''); setTitle(''); setStudentIds([])
    } catch (error) { setResult({ tone: 'error', text: error instanceof Error ? error.message : 'Notification could not be sent.' }) } finally { setBusy(false) }
  }

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_380px]">
    <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
      <div className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Broadcast center</p><h2 className="mt-2 text-2xl font-bold">Send Notification to Students</h2><p className="mt-1 text-sm text-[#858698]">Send an in-app announcement and real SMS through the configured gateway.</p></div>
      {!configured && <div className="mb-5 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]"><b>SMS gateway not configured.</b><span className="mt-1 block text-xs">Set AFRICAS_TALKING_USERNAME, AFRICAS_TALKING_API_KEY, and AFRICAS_TALKING_SENDER_ID on the server before sending.</span></div>}
      <div className="flex flex-col gap-4">
        <label className="text-xs font-bold">Notification title <span className="font-normal text-[#999baa]">(optional)</span><input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm outline-none focus:border-[#5046e5]" placeholder="e.g. Operating Systems class update" /></label>
        <label className="text-xs font-bold">Recipients<select value={recipientType} onChange={(event) => { setRecipientType(event.target.value); setStudentIds([]) }} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal"><option value="all">All Students</option><option value="department">Students by Department</option><option value="course">Students by Course</option><option value="individual">Individual Student</option></select></label>
        {recipientType === 'department' && <label className="text-xs font-bold">Department<select value={department} onChange={(event) => setDepartment(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal"><option value="">Choose department</option>{departments.map((item) => <option key={item}>{item}</option>)}</select></label>}
        {recipientType === 'course' && <label className="text-xs font-bold">Course<select value={courseId} onChange={(event) => setCourseId(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal"><option value="">Choose course</option>{courses.map((course) => <option key={course._id} value={course._id}>{course.code} · {course.name}</option>)}</select></label>}
        {recipientType === 'individual' && <div className="rounded-xl border p-3"><p className="text-xs font-bold">Students</p><div className="mt-2 max-h-40 overflow-auto">{students.map((student) => <label key={student._id} className="flex items-center gap-2 border-b py-2 text-xs last:border-0"><input type="checkbox" checked={studentIds.includes(student._id)} onChange={() => toggleStudent(student._id)} />{student.fullName} · {student.ugr}</label>)}</div></div>}
        <label className="text-xs font-bold">Test recipient <span className="font-normal text-[#999baa]">(optional, recommended first)</span><input value={testRecipient} onChange={(event) => setTestRecipient(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="09xxxxxxxx" /></label>
        <label className="text-xs font-bold">Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} className="mt-2 min-h-32 w-full resize-y rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="Dear students, your class will be held tomorrow at 10:00 AM..." /><span className="mt-1 block text-right text-[10px] font-normal text-[#999baa]">{message.length}/1000</span></label>
        <div className="rounded-xl bg-[#f7f8fc] p-4"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#858698]">Preview · {recipientSummary}</p><p className="mt-3 whitespace-pre-wrap text-sm text-[#1d1d32]">{message || 'Your message preview will appear here.'}</p></div>
        {result && <div role="status" className={`rounded-xl border p-4 text-sm ${result.tone === 'success' ? 'border-[#bde8d7] bg-[#effbf6] text-[#187451]' : 'border-[#f0c7c7] bg-[#fff3f3] text-[#a33b3b]'}`}>{result.text}</div>}
        <button type="button" disabled={busy || !configured} onClick={submit} className="rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-50">{busy ? 'Sending notification…' : 'Send Notification'}</button>
      </div>
    </section>
    <aside className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex items-center justify-between"><div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">History</p><h2 className="mt-2 text-xl font-bold">Notification history</h2></div><button className="text-xs font-bold text-[#5046e5]" onClick={() => loadData().catch(() => undefined)}>Refresh</button></div><div className="mt-5 space-y-3">{history.length === 0 ? <p className="text-sm text-[#858698]">No campaigns have been sent.</p> : history.map((campaign) => <div key={campaign._id} className="rounded-xl border p-3"><div className="flex items-start justify-between gap-3"><b className="text-sm">{campaign.title || 'Academic announcement'}</b><span className="text-[10px] font-bold uppercase text-[#269b77]">{campaign.status}</span></div><p className="mt-1 line-clamp-2 text-xs text-[#858698]">{campaign.message}</p><p className="mt-2 text-[10px] text-[#858698]">{campaign.successfulMessages} accepted · {campaign.failedMessages} failed · {new Date(campaign.createdAt).toLocaleString()}</p></div>)}</div></aside>
  </div>
}
