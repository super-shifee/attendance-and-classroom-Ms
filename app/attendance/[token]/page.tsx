'use client'

import { useEffect, useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, ShieldCheck } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string }; expiresAt: string }
type Result = { studentName: string; ugr: string; course: string; classroom: string; date: string; time: string; status: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  useEffect(() => {
    params.then(({ token: value }) => {
      setToken(value)
      fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) })
        .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'This session is no longer available.'); setSession(data) })
        .catch((error) => setMessage(error instanceof Error ? error.message : 'This session is no longer available.'))
        .finally(() => setLoading(false))
    })
  }, [params])

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    setSubmitting(true)
    setMessage('')
    try {
      const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, deviceInfo: navigator.userAgent }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      const checked = new Date(data.record.checkInTime)
      setResult({ studentName: data.record.studentFullName, ugr: data.record.ugr, course: `${data.record.courseCode} · ${data.record.course}`, classroom: `${data.record.classroom} · ${data.record.campus}`, date: checked.toLocaleDateString(), time: checked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status: data.record.status })
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] text-[#171a2b]"><LoaderCircle className="animate-spin" /></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-lg"><div className="mb-8 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-[#858698]">Secure classroom attendance</p></div></div>{result ? <section role="status" className="rounded-3xl border border-[#d7efe5] bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-[#269b77]" /><h1 className="mt-5 text-2xl font-bold">Attendance Taken Successfully!</h1><div className="mt-6 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><span className="text-[#858698]">Student</span><b className="mt-1 block">{result.studentName}</b></p><p><span className="text-[#858698]">UGR</span><b className="mt-1 block">{result.ugr}</b></p><p><span className="text-[#858698]">Course</span><b className="mt-1 block">{result.course}</b></p><p><span className="text-[#858698]">Classroom</span><b className="mt-1 block">{result.classroom}</b></p><p><span className="text-[#858698]">Attendance time</span><b className="mt-1 block">{result.date} · {result.time}</b></p><p><span className="text-[#858698]">Status</span><b className="mt-1 block text-[#269b77]">{result.status}</b></p></div></section> : <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Student attendance verification</p><h1 className="mt-2 text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><b>{session.course?.code} · {session.course?.name}</b></p><p className="text-[#77798b]">{session.classroom?.name} · {session.classroom?.campus}</p>{session.lecturer?.name && <p className="text-[#77798b]">Lecturer: {session.lecturer.name}</p>}</div>}<form onSubmit={submit} className="mt-6 flex flex-col gap-4"><label className="text-sm font-semibold">Full name<input required minLength={2} value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dedfe8] px-4 py-3 outline-none focus:border-[#5046e5]" /></label><label className="text-sm font-semibold">University registration number<input required minLength={3} value={ugr} onChange={(event) => setUgr(event.target.value)} className="mt-2 w-full rounded-xl border border-[#dedfe8] px-4 py-3 uppercase outline-none focus:border-[#5046e5]" /></label>{message && <p role="alert" className="flex items-start gap-2 rounded-2xl bg-[#fff1ef] p-4 text-sm text-[#9a433d]"><AlertCircle className="mt-0.5 size-4 shrink-0" />{message}</p>}<button type="submit" disabled={submitting || !session} className="mt-2 rounded-xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:cursor-not-allowed disabled:opacity-50">{submitting ? <span className="flex items-center justify-center gap-2"><LoaderCircle className="size-4 animate-spin" />Submitting attendance…</span> : 'Submit attendance'}</button></form></section>}</div></main>
}
