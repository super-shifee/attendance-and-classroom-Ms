'use client'

import { useEffect, useMemo, useState } from 'react'
import { Bell, ChevronDown, LoaderCircle, Search, Smartphone } from 'lucide-react'

type Student = { _id: string; fullName: string; ugr: string; phoneNumber: string; department?: string; pushSubscriptionId: string }
type RecipientResult = { studentName: string; ugr: string; deliveryStatus: string; acceptedByProvider: boolean; error?: string }
type CampaignRecipient = { fullName?: string; ugr?: string; phone?: string; ok?: boolean; deliveryStatus?: string; error?: string }
type Campaign = { _id: string; title?: string; message: string; channel?: 'SMS' | 'PUSH'; totalRecipients: number; successfulMessages: number; failedMessages: number; excludedRecipients: number; status: string; createdAt: string; recipients?: CampaignRecipient[] }
type DeliveryChannel = 'SMS' | 'PUSH'

const MAX_RECIPIENTS = 50

export default function NotificationCenter() {
  const [title, setTitle] = useState('')
  const [message, setMessage] = useState('')
  const [className, setClassName] = useState('')
  const [roomNumber, setRoomNumber] = useState('')
  const [classStartTime, setClassStartTime] = useState('')
  const [channel, setChannel] = useState<DeliveryChannel>('SMS')
  const [query, setQuery] = useState('')
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [students, setStudents] = useState<Student[]>([])
  const [history, setHistory] = useState<Campaign[]>([])
  const [configured, setConfigured] = useState(false)
  const [pushConfigured, setPushConfigured] = useState(false)
  const [pushConfigMessage, setPushConfigMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [savingMapping, setSavingMapping] = useState<string | null>(null)
  const [subscriptionDrafts, setSubscriptionDrafts] = useState<Record<string, string>>({})
  const [result, setResult] = useState<{ tone: 'success' | 'error'; text: string; details?: RecipientResult[] } | null>(null)
  const [loadError, setLoadError] = useState('')

  async function loadData() {
    const response = await fetch('/api/notifications', { cache: 'no-store' })
    const data = await response.json()
    if (!response.ok) throw new Error(data.error || 'Could not load notification data.')
    setHistory(data.notifications || [])
    setStudents(data.students || [])
    setConfigured(Boolean(data.configured))
    setPushConfigured(Boolean(data.pushConfigured))
    setPushConfigMessage(data.pushConfigurationMessage || 'Configure OneSignal server credentials before sending push notifications.')
    setSubscriptionDrafts(Object.fromEntries((data.students || []).map((student: Student) => [student._id, student.pushSubscriptionId || ''])))
    setLoadError('')
  }

  useEffect(() => { loadData().catch((error) => setLoadError(error instanceof Error ? error.message : 'Could not load notification data.')) }, [])

  const visibleStudents = useMemo(() => {
    const term = query.trim().toLocaleLowerCase()
    if (!term) return students
    return students.filter((student) => `${student.fullName} ${student.ugr} ${student.phoneNumber}`.toLocaleLowerCase().includes(term))
  }, [students, query])
  const selectedStudents = useMemo(() => students.filter((student) => selectedIds.includes(student._id)), [students, selectedIds])
  const allVisibleSelected = visibleStudents.length > 0 && visibleStudents.every((student) => selectedIds.includes(student._id))
  const allStudentsSelected = students.length > 0 && selectedIds.length === students.length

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
    setSavingMapping(student._id); setResult(null)
    try {
      const response = await fetch('/api/notifications/subscriptions', {
        method: 'PUT', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ studentId: student._id, subscriptionId }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The subscription could not be linked.')
      setStudents((current) => current.map((item) => item._id === student._id ? { ...item, pushSubscriptionId: data.mapping.subscriptionId } : item))
      setResult({ tone: 'success', text: `OneSignal subscription linked to ${student.fullName}.` })
    } catch (error) {
      setResult({ tone: 'error', text: error instanceof Error ? error.message : 'The subscription could not be linked.' })
    } finally { setSavingMapping(null) }
  }

  async function unlinkSubscription(student: Student) {
    setSavingMapping(student._id); setResult(null)
    try {
      const response = await fetch(`/api/notifications/subscriptions?studentId=${encodeURIComponent(student._id)}`, { method: 'DELETE' })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'The subscription could not be unlinked.')
      setStudents((current) => current.map((item) => item._id === student._id ? { ...item, pushSubscriptionId: '' } : item))
      setSubscriptionDrafts((current) => ({ ...current, [student._id]: '' }))
      setResult({ tone: 'success', text: `OneSignal subscription unlinked from ${student.fullName}.` })
    } catch (error) {
      setResult({ tone: 'error', text: error instanceof Error ? error.message : 'The subscription could not be unlinked.' })
    } finally { setSavingMapping(null) }
  }

  async function submit() {
    if (!title.trim()) return setResult({ tone: 'error', text: 'Enter a notification title.' })
    if (!message.trim()) return setResult({ tone: 'error', text: 'Write a message before sending.' })
    if (!selectedIds.length) return setResult({ tone: 'error', text: 'Select at least one registered student.' })
    if (selectedIds.length > MAX_RECIPIENTS) return setResult({ tone: 'error', text: `Select no more than ${MAX_RECIPIENTS} students per test campaign.` })
    if (channel === 'SMS' && !configured) return setResult({ tone: 'error', text: 'SMS gateway is not configured. Add AFRICAS_TALKING_USERNAME, AFRICAS_TALKING_API_KEY, and AFRICAS_TALKING_SENDER_ID as server environment variables.' })
    if (channel === 'PUSH' && !pushConfigured) return setResult({ tone: 'error', text: pushConfigMessage })
    const unmapped = channel === 'PUSH' ? selectedStudents.filter((student) => !student.pushSubscriptionId).length : 0
    const channelName = channel === 'SMS' ? "SMS to registered phone numbers" : 'OneSignal push to linked subscriptions'
    const confirmation = `Send ${channelName} to ${selectedIds.length} selected student${selectedIds.length === 1 ? '' : 's'}?${unmapped ? ` ${unmapped} selected student(s) have no linked OneSignal subscription and will be skipped.` : ''}`
    if (!window.confirm(confirmation)) return

    setBusy(true); setResult(null)
    try {
      const response = await fetch('/api/notifications', {
        method: 'POST', headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ title, message, channel, studentIds: selectedIds, className, roomNumber, classStartTime }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Notification could not be sent.')
      const provider = channel === 'SMS' ? "Africa's Talking" : 'OneSignal'
      setResult({
        tone: data.failed || data.skipped ? 'error' : 'success',
        text: `Campaign complete: ${data.total} selected; ${data.accepted} accepted by ${provider}, ${data.failed} failed, ${data.skipped} skipped. Provider acceptance does not confirm device delivery.`,
        details: data.results,
      })
      setSelectedIds([])
      setTitle(''); setMessage(''); setClassName(''); setRoomNumber(''); setClassStartTime('')
      await loadData()
    } catch (error) {
      setResult({ tone: 'error', text: error instanceof Error ? error.message : 'Notification could not be sent.' })
    } finally { setBusy(false) }
  }

  const pushSubscribers = students.filter((student) => student.pushSubscriptionId).length
  const canSend = !busy && selectedIds.length > 0 && selectedIds.length <= MAX_RECIPIENTS && (channel === 'SMS' ? configured : pushConfigured)

  return <div className="grid gap-6 xl:grid-cols-[minmax(0,1fr)_400px]">
    <section className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
      <div className="mb-6"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Broadcast center</p><h2 className="mt-2 text-2xl font-bold">Send Notification to Students</h2><p className="mt-1 text-sm text-[#858698]">Choose registered students and send through SMS or OneSignal push.</p></div>
      <div role="alert" className="mb-5 rounded-xl border border-amber-300 bg-amber-50 p-4 text-sm text-amber-900"><b>Testing only — not production-secure.</b><span className="mt-1 block text-xs">This dashboard currently has no authentication or role-based authorization. Keep it private and do not use it to send real bulk messages until access control is added.</span></div>
      {!configured && <div className="mb-4 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]"><b>SMS gateway not configured.</b><span className="mt-1 block text-xs">Set AFRICAS_TALKING_USERNAME, AFRICAS_TALKING_API_KEY, and AFRICAS_TALKING_SENDER_ID as server environment variables.</span></div>}
      {!pushConfigured && <div className="mb-4 rounded-xl border border-[#f0dfae] bg-[#fff9e8] p-4 text-sm text-[#765d1a]"><b>OneSignal server sending not configured.</b><span className="mt-1 block text-xs">{pushConfigMessage}</span></div>}
      {loadError && <div role="alert" className="mb-4 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{loadError}</div>}

      <section aria-labelledby="recipient-list-title" className="rounded-xl border border-[#e8e9f1]">
        <div className="border-b border-[#e8e9f1] p-4">
          <div className="flex flex-wrap items-center justify-between gap-3"><div><h3 id="recipient-list-title" className="text-sm font-bold">Registered students</h3><p className="mt-1 text-xs text-[#858698]">{selectedIds.length} selected of {students.length} · {pushSubscribers} linked push subscriptions</p></div><button type="button" onClick={toggleAll} className="rounded-lg border border-[#e0e1ea] px-3 py-2 text-xs font-semibold text-[#5046e5] hover:bg-[#f7f6ff]">{allStudentsSelected ? 'Clear selection' : 'Select all registered'}</button></div>
          <label className="relative mt-3 block"><span className="sr-only">Search students by name, UGR, or phone</span><Search className="absolute left-3 top-3 text-[#9295a5]" size={16} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder="Search name, UGR, or phone" className="h-10 w-full rounded-lg border border-[#e0e1ea] pl-9 pr-3 text-sm outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" /></label>
          <label className="mt-3 flex items-center gap-2 text-xs font-semibold text-[#5d6172]"><input type="checkbox" checked={allVisibleSelected} onChange={toggleVisible} className="size-4 accent-[#5046e5]" /> Select all visible ({visibleStudents.length})</label>
        </div>
        <div className="max-h-[420px] overflow-auto">
          {students.length === 0 && !loadError ? <div role="status" className="p-8 text-center text-sm text-[#858698]">Loading registered students…</div> : visibleStudents.length === 0 ? <div className="p-8 text-center text-sm text-[#858698]">No students match your search.</div> : <div className="divide-y divide-[#f0f1f5]">{visibleStudents.map((student) => <article key={student._id} className="p-3 sm:p-4">
            <div className="flex items-start gap-3"><input aria-label={`Select ${student.fullName}`} type="checkbox" checked={selectedIds.includes(student._id)} onChange={() => toggleStudent(student._id)} className="mt-1 size-4 shrink-0 accent-[#5046e5]" /><div className="min-w-0 flex-1"><p className="truncate text-sm font-semibold text-[#25283b]">{student.fullName}</p><p className="mt-0.5 flex flex-wrap gap-x-2 text-xs text-[#777b8c]"><span>UGR: {student.ugr}</span><span>Phone: {student.phoneNumber || 'Not provided'}</span></p><div className="mt-2 flex flex-wrap items-center gap-2"><label className="sr-only" htmlFor={`push-id-${student._id}`}>OneSignal subscription ID for {student.fullName}</label><input id={`push-id-${student._id}`} value={subscriptionDrafts[student._id] ?? ''} onChange={(event) => setSubscriptionDrafts((current) => ({ ...current, [student._id]: event.target.value }))} placeholder="OneSignal subscription ID (optional)" className="h-8 min-w-0 flex-1 rounded-md border border-[#e4e5ed] px-2 text-[11px] outline-none focus:border-[#5046e5] sm:min-w-72" /><button type="button" onClick={() => saveSubscription(student)} disabled={savingMapping === student._id} className="h-8 rounded-md border border-[#e4e5ed] px-2.5 text-[11px] font-semibold text-[#5046e5] hover:bg-[#f7f6ff] disabled:opacity-50">{savingMapping === student._id ? 'Saving…' : 'Link push ID'}</button>{student.pushSubscriptionId && <button type="button" onClick={() => unlinkSubscription(student)} disabled={savingMapping === student._id} className="h-8 rounded-md px-2 text-[11px] text-[#777b8c] hover:bg-slate-50">Unlink</button>}</div></div></div>
          </article>)}</div>}
        </div>
        <p className="border-t border-[#e8e9f1] bg-slate-50 px-4 py-2 text-[10px] leading-relaxed text-[#777b8c]">Push IDs are linked separately from phone numbers. For this testing setup, copy an opted-in browser’s subscription ID from the OneSignal prompt and manually link it to the correct student.</p>
      </section>

      <div className="mt-6 flex flex-col gap-4">
        <div className="grid gap-4 sm:grid-cols-2">
          <label className="text-xs font-bold">Notification title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={160} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="e.g. Web Development Class Starting!" /></label>
          <label className="text-xs font-bold">Delivery method<select value={channel} onChange={(event) => setChannel(event.target.value as DeliveryChannel)} className="mt-2 w-full rounded-xl border bg-white px-3 py-3 text-sm font-normal"><option value="SMS">SMS · Africa&apos;s Talking</option><option value="PUSH">OneSignal Push</option></select></label>
        </div>
        <label className="text-xs font-bold">Message<textarea value={message} onChange={(event) => setMessage(event.target.value)} maxLength={1000} className="mt-2 min-h-28 w-full resize-y rounded-xl border px-3 py-3 text-sm font-normal outline-none focus:border-[#5046e5]" placeholder="Dear students, your class is starting now. Please come to the lab." /><span className="mt-1 block text-right text-[10px] font-normal text-[#999baa]">{message.length}/1000</span></label>
        <div className="grid gap-4 sm:grid-cols-3"><label className="text-xs font-bold">Class name<input value={className} onChange={(event) => setClassName(event.target.value)} maxLength={120} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" placeholder="Optional" /></label><label className="text-xs font-bold">Room number<input value={roomNumber} onChange={(event) => setRoomNumber(event.target.value)} maxLength={80} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" placeholder="Optional" /></label><label className="text-xs font-bold">Class start time<input type="time" value={classStartTime} onChange={(event) => setClassStartTime(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm font-normal" /></label></div>
        <div className="rounded-xl bg-[#f7f8fc] p-4"><p className="text-[10px] font-bold uppercase tracking-[.15em] text-[#858698]">Preview · {selectedIds.length} selected · {channel === 'SMS' ? 'SMS' : 'Push'}</p><p className="mt-2 font-semibold text-sm text-[#1d1d32]">{title || 'Notification title'}</p><p className="mt-1 whitespace-pre-wrap text-sm text-[#55566a]">{message || 'Your message preview will appear here.'}</p>{(className || roomNumber || classStartTime) && <p className="mt-2 text-xs text-[#777b8c]">{[className, roomNumber && `Room ${roomNumber}`, classStartTime && `Starts ${classStartTime}`].filter(Boolean).join(' · ')}</p>}</div>
        {result && <div role={result.tone === 'error' ? 'alert' : 'status'} className={`rounded-xl border p-4 text-sm ${result.tone === 'success' ? 'border-[#bde8d7] bg-[#effbf6] text-[#187451]' : 'border-[#f0c7c7] bg-[#fff3f3] text-[#a33b3b]'}`}><p>{result.text}</p>{result.details && <ul className="mt-3 max-h-48 overflow-auto border-t border-current/10 pt-2 text-xs">{result.details.map((item, index) => <li key={`${item.ugr}-${index}`} className="flex flex-wrap justify-between gap-x-4 py-1"><span>{item.studentName} · {item.ugr}</span><span>{item.deliveryStatus}{item.error ? ` · ${item.error}` : ''}</span></li>)}</ul>}</div>}
        <button type="button" disabled={!canSend} onClick={submit} className="flex min-h-12 items-center justify-center gap-2 rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-50">{busy ? <><LoaderCircle className="animate-spin" size={16} /> Sending…</> : channel === 'SMS' ? <><Smartphone size={16} /> Send SMS</> : <><Bell size={16} /> Send Push</>}</button>
        {selectedIds.length > MAX_RECIPIENTS && <p role="alert" className="text-xs text-red-700">Testing limit: choose no more than {MAX_RECIPIENTS} recipients per campaign.</p>}
        <p className="text-[10px] leading-relaxed text-[#9295a5]">Before sending, you will confirm the selected recipient count and delivery channel. Status “Accepted” means the provider accepted the request; it does not guarantee delivery to the device. Sending also creates the existing in-app announcement for selected students.</p>
      </div>
    </section>

    <aside className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6"><div className="flex items-center justify-between gap-3"><div><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">History</p><h2 className="mt-2 text-xl font-bold">Notification history</h2></div><button type="button" className="text-xs font-bold text-[#5046e5]" onClick={() => loadData().catch((error) => setLoadError(error.message))}>Refresh</button></div><div className="mt-5 flex flex-col gap-3">{history.length === 0 ? <p className="text-sm text-[#858698]">No campaigns have been sent.</p> : history.map((campaign) => <details key={campaign._id} className="rounded-xl border p-3"><summary className="cursor-pointer list-none"><div className="flex items-start justify-between gap-3"><div className="min-w-0"><b className="block truncate text-sm">{campaign.title || 'Academic announcement'}</b><p className="mt-1 line-clamp-2 text-xs text-[#858698]">{campaign.message}</p></div><ChevronDown size={16} className="mt-1 shrink-0 text-[#777b8c]" /></div><div className="mt-3 flex flex-wrap items-center gap-2 text-[10px]"><span className={`rounded-md px-2 py-1 font-bold ${campaign.channel === 'PUSH' ? 'bg-violet-50 text-violet-700' : 'bg-blue-50 text-blue-700'}`}>{campaign.channel ?? 'SMS'}</span><span className="font-bold text-[#45495c]">{campaign.status}</span><span className="text-[#858698]">{campaign.successfulMessages} accepted · {campaign.failedMessages} failed</span></div><p className="mt-2 text-[10px] text-[#858698]">{campaign.totalRecipients} recipient(s) · {new Date(campaign.createdAt).toLocaleString()}</p></summary><ul className="mt-3 border-t pt-2 text-xs">{campaign.recipients?.length ? campaign.recipients.map((recipient, index) => <li key={`${recipient.ugr}-${index}`} className="border-b py-2 last:border-0"><p className="font-semibold text-[#393c4f]">{recipient.fullName || 'Student'} · {recipient.ugr || 'UGR unavailable'}</p><p className="mt-0.5 text-[10px] text-[#85899b]">Phone {recipient.phone || 'Not provided'} · {recipient.deliveryStatus ?? (recipient.ok ? 'ACCEPTED' : 'FAILED')}{recipient.error ? ` · ${recipient.error}` : ''}</p></li>) : <li className="py-2 text-[11px] text-[#85899b]">Recipient-level details are not available for this earlier campaign.</li>}</ul></details>)}</div></aside>
  </div>
}
