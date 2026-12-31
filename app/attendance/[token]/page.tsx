'use client'

import { useEffect, useState } from 'react'
import { CheckCircle2, LoaderCircle, LogIn, ShieldCheck } from 'lucide-react'

type Session = {
  course?: { code?: string; name?: string }
  lecturer?: { name?: string }
  classroom?: { name?: string; campus?: string }
  expiresAt?: string
}
type StudentIdentity = { fullName: string; ugr: string }
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string; status?: string }

export type StudentAttendancePageProps = { params?: Promise<{ token?: string }>; searchParams?: Promise<{ token?: string | string[] }>; initialToken?: string }

export default function StudentAttendancePage({ params, searchParams, initialToken }: StudentAttendancePageProps) {
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [identity, setIdentity] = useState<StudentIdentity | null>(null)
  const [authenticated, setAuthenticated] = useState(false)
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

    Promise.all([tokenPromise, fetch('/api/auth/session', { cache: 'no-store' }).then((response) => response.json().catch(() => ({ authenticated: false })))])
      .then(async ([resolved, auth]) => {
        if (cancelled) return
        const browserToken = typeof window !== 'undefined'
          ? window.location.pathname.split('/').filter(Boolean).at(-1) || new URLSearchParams(window.location.search).get('token') || ''
          : ''
        const value = resolved || browserToken
        if (!value) {
          setError('Invalid attendance link. Please scan the QR code provided by your instructor.')
          return
        }
        setToken(value)
        if (auth?.authenticated) {
          setAuthenticated(true)
          if (auth.student) setIdentity({ fullName: auth.student.fullName, ugr: auth.student.ugr })
        }
        const response = await fetch('/api/attendance/validate', {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ token: value }),
        })
        const data = await response.json().catch(() => ({}))
        if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.')
        setSession(data)
      })
      .catch((cause) => {
        if (!cancelled) setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.')
      })
      .finally(() => {
        if (!cancelled) setLoading(false)
      })
    return () => { cancelled = true }
  }, [initialToken, params, searchParams])

  async function submit() {
    setError('')
    setSubmitting(true)
    try {
      const response = await fetch('/api/attendance/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, deviceInfo: navigator.userAgent.slice(0, 300) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      setRecord(data.record)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.')
    } finally {
      setSubmitting(false)
    }
  }

  if (loading) {
    return <main className="flex min-h-screen items-center justify-center bg-background"><LoaderCircle className="animate-spin text-muted-foreground" aria-label="Loading attendance session" /></main>
  }

  if (record) {
    return (
      <main className="min-h-screen bg-background px-4 py-8">
        <section className="mx-auto max-w-lg rounded-3xl border border-border bg-card p-7 text-center shadow-sm">
          <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
          <h1 className="mt-4 font-heading text-2xl font-bold">Attendance recorded</h1>
          <p className="mt-3 text-sm">{record.studentFullName} · {record.ugr}</p>
          <p className="mt-1 text-sm font-semibold text-muted-foreground">{record.courseCode} · {record.course}</p>
          <a href="/student/attendance" className="mt-6 inline-flex h-11 items-center rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90">View my attendance</a>
        </section>
      </main>
    )
  }

  const next = token ? `/attendance/${encodeURIComponent(token)}` : '/attendance'

  return (
    <main className="min-h-screen bg-background px-4 py-8 text-foreground">
      <section className="mx-auto max-w-lg rounded-3xl border border-border bg-card p-6 shadow-sm sm:p-8">
        <div className="mb-6 flex items-center gap-3">
          <div className="grid size-11 place-items-center rounded-xl bg-primary text-primary-foreground"><ShieldCheck aria-hidden="true" /></div>
          <div><p className="font-heading font-bold">Attendly</p><p className="text-xs text-muted-foreground">Secure classroom attendance</p></div>
        </div>

        {session && (
          <div className="mb-5 grid gap-1.5 rounded-2xl bg-muted p-4 text-sm">
            <p className="font-bold">{session.course?.code} · {session.course?.name}</p>
            <span className="text-muted-foreground">{session.classroom?.name} · {session.classroom?.campus}</span>
            <span className="text-muted-foreground">Lecturer: {session.lecturer?.name}</span>
          </div>
        )}

        {!session && error && <p role="alert" className="rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}

        {session && !authenticated && (
          <>
            <h1 className="font-heading text-xl font-bold">Sign in to check in</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              Attendly records attendance against the signed-in student&apos;s account, so nobody can check in on someone else&apos;s behalf. Sign in with your student account and come back to this link.
            </p>
            <a href={`/login?next=${encodeURIComponent(next)}`} className="mt-5 flex h-12 items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
              <LogIn size={16} aria-hidden="true" /> Sign in as a student
            </a>
          </>
        )}

        {session && authenticated && !identity && (
          <>
            <p role="alert" className="rounded-2xl bg-warning/10 px-4 py-3 text-sm text-warning">
              This account is not a student account. Sign in with your student account to check in.
            </p>
            <a href={`/login?next=${encodeURIComponent(next)}`} className="mt-4 inline-flex text-sm font-bold text-primary hover:underline">Switch account</a>
          </>
        )}

        {session && identity && (
          <>
            <h1 className="font-heading text-xl font-bold">Confirm your attendance</h1>
            <div className="mt-4 grid gap-3">
              <label className="grid gap-1.5 text-xs font-bold text-muted-foreground">
                Student
                <input readOnly value={identity.fullName} className="h-12 rounded-2xl border border-border bg-muted px-4 text-sm font-semibold text-foreground" />
              </label>
              <label className="grid gap-1.5 text-xs font-bold text-muted-foreground">
                Registration number
                <input readOnly value={identity.ugr} className="h-12 rounded-2xl border border-border bg-muted px-4 text-sm font-semibold text-foreground" />
              </label>
            </div>
            <p className="mt-3 text-xs leading-5 text-muted-foreground">These details come from your signed-in account and cannot be edited.</p>
            {error && <p role="alert" className="mt-4 rounded-2xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
            <button type="button" onClick={submit} disabled={submitting} className="mt-5 flex h-12 w-full items-center justify-center gap-2 rounded-2xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {submitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
              {submitting ? 'Submitting attendance…' : 'Submit attendance'}
            </button>
          </>
        )}
      </section>
    </main>
  )
}
