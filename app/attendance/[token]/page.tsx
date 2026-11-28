'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, ShieldCheck } from 'lucide-react'
import AttendanceAnchorStatus from '@/components/solana/attendance-anchor-status'

type Session = {
  course?: { code?: string; name?: string }
  lecturer?: { name?: string }
  classroom?: { name?: string; campus?: string }
}
type RecordData = { _id: string; studentFullName: string; ugr: string; courseCode: string; course: string }

export type StudentAttendancePageProps = { params?: Promise<{ token?: string }>; searchParams?: Promise<{ token?: string | string[] }>; initialToken?: string }

export default function StudentAttendancePage({ params, searchParams, initialToken }: StudentAttendancePageProps) {
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [error, setError] = useState('')
  const [record, setRecord] = useState<RecordData | null>(null)
  const [loading, setLoading] = useState(true)
  const [submitting, setSubmitting] = useState(false)

  useEffect(() => {
    let cancelled = false
    const tokenPromise = initialToken
      ? Promise.resolve(initialToken)
      : Promise.all([
          params?.then((value) => value?.token ?? ''),
          searchParams?.then((value) => {
            const tokenValue = value?.token
            return Array.isArray(tokenValue) ? tokenValue[0] ?? '' : tokenValue ?? ''
          }),
        ]).then(([pathToken, queryToken]) => pathToken || queryToken)

    tokenPromise.then((value) => {
      if (cancelled) return
      const browserToken = typeof window !== 'undefined'
        ? window.location.pathname.split('/').filter(Boolean).at(-1) || new URLSearchParams(window.location.search).get('token') || ''
        : ''
      const resolvedToken = value || browserToken
      if (!resolvedToken) {
        setError('Invalid attendance link. Please scan the QR code provided by your instructor.')
        setLoading(false)
        return
      }
      setToken(resolvedToken)
      fetch('/api/attendance/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: resolvedToken }),
      }).then(async (response) => {
        const data = await response.json()
        if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.')
        setSession(data)
      }).catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.')
      }).finally(() => {
        if (!cancelled) setLoading(false)
      })
    })
    return () => { cancelled = true }
  }, [initialToken, params, searchParams])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const trimmedName = name.trim().replace(/\s+/g, ' ')
    const trimmedUgr = ugr.trim()
    if (trimmedName.length < 2) {
      setError('Enter your full name.')
      return
    }
    if (trimmedUgr.length < 3) {
      setError('Enter your university registration number.')
      return
    }
    setSubmitting(true)
    try {
      const response = await fetch('/api/attendance/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, fullName: trimmedName, ugr: trimmedUgr, deviceInfo: navigator.userAgent }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      setName('')
      setUgr('')
      setRecord(data.record)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc]"><LoaderCircle className="animate-spin" aria-label="Loading attendance session" /></main>
  }

  if (record) {
    return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-emerald-600" aria-hidden="true" /><h1 className="mt-5 text-2xl font-bold">Attendance submitted successfully!</h1><p className="mt-4">{record.studentFullName} · {record.ugr}</p><p className="mt-2 text-sm text-slate-600">{record.courseCode} · {record.course}</p><AttendanceAnchorStatus recordId={record._id} /><button type="button" onClick={() => setRecord(null)} className="mt-6 w-full rounded-2xl border border-[#5046e5] px-4 py-3 font-bold text-[#5046e5]">Submit another student</button></section></main>
  }

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck aria-hidden="true" /></div><div><b>Attendly</b><p className="text-xs text-slate-500">Secure classroom attendance</p></div></div><h1 className="text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{session.course?.code} · {session.course?.name}</b><span className="text-slate-500">{session.classroom?.name} · {session.classroom?.campus}</span><span className="text-slate-500">Lecturer: {session.lecturer?.name}</span></div>}<form onSubmit={submit} className="mt-6 grid gap-4"><label className="grid gap-2 font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="name" required /></label><label className="grid gap-2 font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="off" required /></label>{error && <p role="alert" className="rounded-2xl bg-red-50 px-4 py-3 text-sm text-red-800">{error}</p>}<button type="submit" disabled={submitting} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:opacity-50">{submitting ? 'Submitting attendance…' : 'Submit attendance'}</button></form></section></main>
}
