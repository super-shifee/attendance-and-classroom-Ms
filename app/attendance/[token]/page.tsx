'use client'

import { useEffect, useMemo, useState } from 'react'
import {
  ArrowLeft,
  CheckCircle2,
  Clock3,
  GraduationCap,
  IdCard,
  LoaderCircle,
  MapPin,
  Send,
  UserRound,
} from 'lucide-react'

type Session = {
  course?: { code?: string; name?: string }
  lecturer?: { name?: string }
  classroom?: { name?: string; campus?: string }
  expiresAt?: string
  startedAt?: string
  durationMinutes?: number
}

type RecordData = {
  studentFullName: string
  ugr: string
  courseCode: string
  course: string
  checkInTime?: string
}

function getDuration(session: Session) {
  if (session.durationMinutes) return `${session.durationMinutes} minutes`
  if (session.startedAt && session.expiresAt) {
    const minutes = Math.round((new Date(session.expiresAt).getTime() - new Date(session.startedAt).getTime()) / 60000)
    if (minutes > 0) return `${minutes} minutes`
  }
  return 'Active session'
}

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
      fetch('/api/attendance/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: value }),
      })
        .then(async (response) => {
          const data = await response.json()
          if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.')
          if (!cancelled) setSession(data)
        })
        .catch((cause) => {
          if (!cancelled) setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.')
        })
        .finally(() => {
          if (!cancelled) setLoading(false)
        })
    })
    return () => {
      cancelled = true
    }
  }, [params])

  const sessionStatus = useMemo(() => {
    if (!session) return 'Unavailable'
    if (!session.expiresAt) return 'Active'
    return new Date(session.expiresAt).getTime() > Date.now() ? 'Active' : 'Expired'
  }, [session])

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    const fullName = name.trim()
    const registrationNumber = ugr.trim()
    if (!fullName || !registrationNumber) {
      setError('Enter your full name and university registration number.')
      return
    }
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch('/api/attendance/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, fullName, ugr: registrationNumber, deviceInfo: navigator.userAgent }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      setRecord(data.record)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return (
      <main className="flex min-h-screen items-center justify-center bg-slate-50">
        <LoaderCircle className="size-8 animate-spin text-teal-700" aria-label="Loading attendance session" />
      </main>
    )
  }

  if (record) {
    return (
      <main className="min-h-screen bg-slate-50 px-4 py-8 text-slate-950 sm:py-12">
        <section className="mx-auto max-w-xl rounded-3xl border border-sky-100 bg-white p-7 shadow-[0_18px_50px_-24px_rgba(15,48,75,0.28)] sm:p-10">
          <div className="flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <CheckCircle2 className="size-8" aria-hidden="true" />
          </div>
          <p className="mt-6 text-sm font-semibold uppercase tracking-[0.18em] text-teal-700">Attendance recorded</p>
          <h1 className="mt-2 text-3xl font-bold tracking-tight text-[#102f49]">Attendance taken successfully!</h1>
          <div className="mt-7 grid gap-2 rounded-2xl bg-slate-50 p-5 text-sm">
            <b>{record.studentFullName}</b>
            <span className="text-slate-600">{record.ugr}</span>
            <span className="text-slate-600">{record.courseCode} · {record.course}</span>
            {record.checkInTime && <span className="text-slate-500">Recorded {new Date(record.checkInTime).toLocaleString()}</span>}
          </div>
        </section>
      </main>
    )
  }

  return (
    <main className="min-h-screen bg-slate-50 px-4 py-6 text-slate-950 sm:py-10">
      <div className="mx-auto max-w-3xl">
        <header className="mb-8 flex items-center gap-4">
          <button type="button" onClick={() => window.history.back()} className="flex size-11 items-center justify-center rounded-full border border-sky-100 bg-white text-[#102f49] shadow-sm transition hover:border-teal-300 hover:text-teal-700" aria-label="Go back">
            <ArrowLeft className="size-5" aria-hidden="true" />
          </button>
          <div>
            <p className="text-sm font-medium text-slate-500">Smart Attendance</p>
            <h1 className="text-2xl font-bold tracking-tight text-[#102f49] sm:text-3xl">Student Attendance</h1>
          </div>
        </header>

        <section className="rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_18px_50px_-24px_rgba(15,48,75,0.28)] sm:p-8" aria-labelledby="session-information-heading">
          <div className="flex items-start gap-4 border-b border-sky-50 pb-6">
            <div className="flex size-12 shrink-0 items-center justify-center rounded-2xl bg-teal-50 text-teal-700">
              <GraduationCap className="size-6" aria-hidden="true" />
            </div>
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h2 id="session-information-heading" className="text-xl font-bold text-[#102f49]">Session Information</h2>
                <span className={`rounded-full px-3 py-1 text-xs font-bold ${sessionStatus === 'Active' ? 'bg-emerald-50 text-emerald-700' : 'bg-red-50 text-red-700'}`}>{sessionStatus}</span>
              </div>
              <p className="mt-1 text-sm text-slate-500">Review the class details before checking in.</p>
            </div>
          </div>

          {session ? (
            <div className="grid gap-x-8 gap-y-5 pt-6 sm:grid-cols-2">
              <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Course</p><p className="mt-1 font-semibold text-[#102f49]">{session.course?.code} · {session.course?.name}</p></div>
              <div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Lecturer</p><p className="mt-1 font-semibold text-[#102f49]">{session.lecturer?.name}</p></div>
              <div className="flex gap-3"><MapPin className="mt-0.5 size-4 text-teal-700" aria-hidden="true" /><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Classroom</p><p className="mt-1 font-semibold text-[#102f49]">{session.classroom?.name}{session.classroom?.campus ? ` · ${session.classroom.campus}` : ''}</p></div></div>
              <div className="flex gap-3"><Clock3 className="mt-0.5 size-4 text-teal-700" aria-hidden="true" /><div><p className="text-xs font-semibold uppercase tracking-wider text-slate-400">Session duration</p><p className="mt-1 font-semibold text-[#102f49]">{getDuration(session)}</p></div></div>
            </div>
          ) : <p className="pt-6 text-sm text-red-700" role="alert">{error || 'Attendance session is unavailable.'}</p>}
        </section>

        <section className="mt-6 rounded-3xl border border-sky-100 bg-white p-6 shadow-[0_18px_50px_-24px_rgba(15,48,75,0.22)] sm:p-8" aria-labelledby="student-details-heading">
          <div className="mb-6"><h2 id="student-details-heading" className="text-xl font-bold text-[#102f49]">Student details</h2><p className="mt-1 text-sm text-slate-500">Use the details registered with your university.</p></div>
          <form onSubmit={submit} className="grid gap-5">
            <label className="grid gap-2 text-sm font-semibold text-[#102f49]" htmlFor="full-name"><span className="flex items-center gap-2"><UserRound className="size-4 text-teal-700" aria-hidden="true" />Full Name</span><input id="full-name" value={name} onChange={(event) => setName(event.target.value)} placeholder="Enter your full name" className="h-14 rounded-2xl border border-sky-100 bg-slate-50 px-4 text-base font-normal text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10" autoComplete="name" required /></label>
            <label className="grid gap-2 text-sm font-semibold text-[#102f49]" htmlFor="ugr"><span className="flex items-center gap-2"><IdCard className="size-4 text-teal-700" aria-hidden="true" />University Registration Number (UGR)</span><input id="ugr" value={ugr} onChange={(event) => setUgr(event.target.value)} placeholder="e.g. Ugr/77230/17" className="h-14 rounded-2xl border border-sky-100 bg-slate-50 px-4 text-base font-normal text-slate-950 outline-none transition placeholder:text-slate-400 focus:border-teal-500 focus:bg-white focus:ring-4 focus:ring-teal-500/10" autoComplete="off" required /></label>
            {error && session && <p className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700" role="alert">{error}</p>}
            <button type="submit" disabled={submitting || !session || sessionStatus !== 'Active'} className="mt-1 flex h-14 items-center justify-center gap-2 rounded-2xl bg-teal-700 px-5 font-bold text-white shadow-lg shadow-teal-700/15 transition hover:bg-teal-800 active:scale-[0.99] disabled:cursor-not-allowed disabled:bg-slate-300 disabled:shadow-none">
              {submitting ? <LoaderCircle className="size-5 animate-spin" aria-hidden="true" /> : <Send className="size-5" aria-hidden="true" />} {submitting ? 'Submitting...' : 'Submit Attendance'}
            </button>
          </form>
        </section>
      </div>
    </main>
  )
}
