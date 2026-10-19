'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, ShieldCheck } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string }; expiresAt?: string }
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string; checkInTime?: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [record, setRecord] = useState<RecordData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    params.then(({ token: value }) => {
      if (cancelled) return
      setToken(value)
      fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) })
        .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.'); if (!cancelled) setSession(data) })
        .catch((cause) => { if (!cancelled) setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.') })
        .finally(() => { if (!cancelled) setLoading(false) })
    })
    return () => { cancelled = true }
  }, [params])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    const fullName = name.trim()
    const registrationNumber = ugr.trim()
    if (!fullName || !registrationNumber) { setError('Enter your full name and university registration number.'); return }
    setSubmitting(true); setError('')
    try {
      const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName, ugr: registrationNumber, deviceInfo: navigator.userAgent }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      setRecord(data.record)
    } catch (cause) { setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc]"><LoaderCircle className="size-7 animate-spin text-[#5046e5]" aria-label="Loading attendance session" /></main>
  if (record) return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-7 shadow-sm sm:p-9"><CheckCircle2 className="size-12 text-emerald-600" aria-hidden="true" /><h1 className="mt-5 text-2xl font-bold">Attendance taken successfully!</h1><div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{record.studentFullName}</b><span>{record.ugr}</span><span className="text-slate-600">{record.courseCode} · {record.course}</span>{record.checkInTime && <span className="text-slate-600">Recorded {new Date(record.checkInTime).toLocaleString()}</span>}</div></section></main>

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:py-12"><section className="mx-auto max-w-lg rounded-3xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck aria-hidden="true" /></div><div><b>Attendly</b><p className="text-xs text-slate-500">Classroom attendance</p></div></div><h1 className="text-2xl font-bold">Student Attendance</h1><p className="mt-2 text-sm text-slate-600">Enter your registered details to record attendance.</p>{session && <div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{session.course?.code} · {session.course?.name}</b><span className="text-slate-600">{session.classroom?.name}{session.classroom?.campus ? ` · ${session.classroom.campus}` : ''}</span><span className="text-slate-600">Lecturer: {session.lecturer?.name}</span></div>}<form onSubmit={submit} className="mt-6 grid gap-4"><label className="grid gap-2 text-sm font-semibold" htmlFor="full-name">Student full name<input id="full-name" value={name} onChange={(event) => setName(event.target.value)} className="rounded-2xl border border-slate-300 px-5 py-4 text-base font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/20" autoComplete="name" required /></label><label className="grid gap-2 text-sm font-semibold" htmlFor="ugr">University registration number (UGR)<input id="ugr" value={ugr} onChange={(event) => setUgr(event.target.value)} className="rounded-2xl border border-slate-300 px-5 py-4 text-base font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/20" autoComplete="off" required /></label>{error && <p className="rounded-2xl bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</p>}<button type="submit" disabled={submitting} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white transition hover:bg-[#4338ca] disabled:cursor-not-allowed disabled:opacity-60">{submitting ? 'Submitting attendance…' : 'Submit attendance'}</button></form></section></main>
}
