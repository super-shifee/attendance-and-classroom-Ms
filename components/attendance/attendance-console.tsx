'use client'

import { useCallback, useEffect, useMemo, useState } from 'react'
import QRCode from 'qrcode'
import { CheckCircle2, Copy, LoaderCircle, QrCode, Radio, Square, Users } from 'lucide-react'
import { Badge, Card, EmptyState } from '@/components/ui-kit'

type CourseOption = { id: string; code: string; name: string }
type ClassroomOption = { id: string; name: string; campus: string }
type OpenSession = { _id: string; courseId: string; classroomId: string; startsAt: string; expiresAt: string; status: string }
type LiveRecord = { _id: string; studentFullName: string; ugr: string; status: string; checkInTime: string }

export default function AttendanceConsole({ courses, classrooms }: { courses: CourseOption[]; classrooms: ClassroomOption[] }) {
  const [courseId, setCourseId] = useState(courses[0]?.id ?? '')
  const [classroomId, setClassroomId] = useState(classrooms[0]?.id ?? '')
  const [duration, setDuration] = useState('60')
  const [grace, setGrace] = useState('10')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [openSessions, setOpenSessions] = useState<OpenSession[]>([])
  const [sessionsLoading, setSessionsLoading] = useState(true)
  const [active, setActive] = useState<{ sessionId: string; url: string; qr: string; expiresAt: string; courseId: string } | null>(null)
  const [liveRecords, setLiveRecords] = useState<LiveRecord[]>([])
  const [copied, setCopied] = useState(false)

  const loadOpenSessions = useCallback(async () => {
    try {
      const response = await fetch('/api/attendance/sessions', { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (response.ok && Array.isArray(data.sessions)) {
        setOpenSessions(data.sessions.filter((session: OpenSession) => new Date(session.expiresAt).getTime() > Date.now()))
      }
    } finally {
      setSessionsLoading(false)
    }
  }, [])

  useEffect(() => { void loadOpenSessions() }, [loadOpenSessions])

  useEffect(() => {
    if (!active) { setLiveRecords([]); return }
    let activePoll = true
    const load = async () => {
      const response = await fetch(`/api/attendance/records?sessionId=${encodeURIComponent(active.sessionId)}&limit=200`, { cache: 'no-store' })
      const data = await response.json().catch(() => ({}))
      if (activePoll && response.ok && Array.isArray(data.records)) setLiveRecords(data.records)
    }
    void load()
    const timer = window.setInterval(load, 5000)
    return () => { activePoll = false; window.clearInterval(timer) }
  }, [active])

  const courseById = useMemo(() => new Map(courses.map((course) => [course.id, course])), [courses])
  const classroomById = useMemo(() => new Map(classrooms.map((room) => [room.id, room])), [classrooms])

  async function startSession(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setError('')
    const durationMinutes = Number(duration)
    const gracePeriodMinutes = Number(grace)
    if (!courseId || !classroomId) return setError('Select a course and a classroom.')
    if (!Number.isInteger(durationMinutes) || durationMinutes < 1 || durationMinutes > 240) return setError('Duration must be a whole number between 1 and 240 minutes.')
    if (!Number.isInteger(gracePeriodMinutes) || gracePeriodMinutes < 0 || gracePeriodMinutes > 60) return setError('Grace period must be between 0 and 60 minutes.')
    setBusy(true)
    try {
      const response = await fetch('/api/attendance/sessions', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ courseId, classroomId, durationMinutes, gracePeriodMinutes }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The attendance session could not be created.')
      if (typeof data.url !== 'string' || !data.url) throw new Error('The attendance link could not be generated.')
      const qr = await QRCode.toDataURL(data.url, { errorCorrectionLevel: 'H', margin: 3, width: 480, color: { dark: '#171a2b', light: '#ffffff' } })
      setActive({ sessionId: String(data.session._id), url: data.url, qr, expiresAt: data.expiresAt, courseId })
      setCopied(false)
      await loadOpenSessions()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The attendance session could not be created.')
    } finally {
      setBusy(false)
    }
  }

  async function showQr(session: OpenSession) {
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/attendance/qr', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId: session._id }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'A new QR code could not be generated.')
      const qr = await QRCode.toDataURL(data.url, { errorCorrectionLevel: 'H', margin: 3, width: 480, color: { dark: '#171a2b', light: '#ffffff' } })
      setActive({ sessionId: session._id, url: data.url, qr, expiresAt: data.expiresAt, courseId: session.courseId })
      setCopied(false)
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'A new QR code could not be generated.')
    } finally {
      setBusy(false)
    }
  }

  async function closeSession(sessionId: string) {
    setError('')
    setBusy(true)
    try {
      const response = await fetch('/api/attendance/close', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'The session could not be closed.')
      if (active?.sessionId === sessionId) setActive(null)
      await loadOpenSessions()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'The session could not be closed.')
    } finally {
      setBusy(false)
    }
  }

  async function copyLink() {
    if (!active) return
    try { await navigator.clipboard.writeText(active.url); setCopied(true) } catch { setCopied(false) }
  }

  if (!courses.length || !classrooms.length) {
    return (
      <EmptyState
        title={!courses.length ? 'No courses are assigned to you yet' : 'No classrooms are set up for your department'}
        description={!courses.length
          ? 'Your HOD or administrator assigns courses to lecturers. Once a course is assigned to you, you can open attendance sessions here.'
          : 'Your HOD or administrator creates classrooms for the department. A classroom is required to open a session.'}
      />
    )
  }

  return (
    <div className="grid items-start gap-6 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <Card title="Start a session" description="Students scan the QR code with their signed-in account to check in.">
        <form onSubmit={startSession} className="flex flex-col gap-4">
          <label className="text-xs font-bold">Course
            <select value={courseId} onChange={(event) => setCourseId(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15">
              {courses.map((course) => <option key={course.id} value={course.id}>{course.code} · {course.name}</option>)}
            </select>
          </label>
          <label className="text-xs font-bold">Classroom
            <select value={classroomId} onChange={(event) => setClassroomId(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15">
              {classrooms.map((room) => <option key={room.id} value={room.id}>{room.name} · {room.campus}</option>)}
            </select>
          </label>
          <div className="grid grid-cols-2 gap-3">
            <label className="text-xs font-bold">Duration (minutes)
              <input type="number" min={1} max={240} value={duration} onChange={(event) => setDuration(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
            </label>
            <label className="text-xs font-bold">Grace period (minutes)
              <input type="number" min={0} max={60} value={grace} onChange={(event) => setGrace(event.target.value)} className="mt-1.5 h-11 w-full rounded-xl border border-input bg-card px-3 text-sm font-normal outline-none focus:border-primary focus:ring-2 focus:ring-primary/15" />
            </label>
          </div>
          <p className="text-xs leading-5 text-muted-foreground">Check-ins after the grace period are recorded as LATE. The QR code expires when the session ends.</p>
          {error && <p role="alert" className="rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
          <button disabled={busy} className="flex h-12 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <QrCode size={16} aria-hidden="true" />}
            {busy ? 'Working…' : 'Open session & generate QR'}
          </button>
        </form>
      </Card>

      <div className="flex flex-col gap-6">
        {active ? (
          <Card
            title={`QR code · ${courseById.get(active.courseId)?.code ?? 'Course'}`}
            description={`Valid until ${new Date(active.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}. Anyone with this link can only check in as themselves.`}
            action={<Badge tone="success"><Radio size={11} className="mr-1" aria-hidden="true" /> LIVE</Badge>}
          >
            <div className="flex flex-col gap-6 sm:flex-row">
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={active.qr} alt={`Attendance QR code for ${courseById.get(active.courseId)?.code ?? 'the session'}`} className="size-56 shrink-0 rounded-2xl border border-border bg-white p-2" />
              <div className="flex min-w-0 flex-1 flex-col gap-3">
                <div className="rounded-xl bg-muted p-3">
                  <p className="text-[11px] font-bold uppercase tracking-[.14em] text-muted-foreground">Attendance link</p>
                  <p className="mt-1 break-all text-xs leading-5">{active.url}</p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button type="button" onClick={copyLink} className="flex h-10 items-center gap-2 rounded-xl border border-border px-3.5 text-xs font-bold text-foreground hover:bg-muted">
                    <Copy size={14} aria-hidden="true" /> {copied ? 'Copied' : 'Copy link'}
                  </button>
                  <button type="button" onClick={() => closeSession(active.sessionId)} disabled={busy} className="flex h-10 items-center gap-2 rounded-xl border border-destructive/30 px-3.5 text-xs font-bold text-destructive hover:bg-destructive/5 disabled:opacity-50">
                    <Square size={13} aria-hidden="true" /> Close session
                  </button>
                </div>
                <div className="rounded-xl border border-border p-3">
                  <p className="flex items-center gap-2 text-xs font-bold"><Users size={14} aria-hidden="true" /> Checked in so far: {liveRecords.length}</p>
                  {liveRecords.length === 0 ? (
                    <p className="mt-2 text-xs text-muted-foreground">Waiting for students to scan…</p>
                  ) : (
                    <ul className="mt-2 flex max-h-44 flex-col gap-2 overflow-auto text-xs">
                      {liveRecords.map((record) => (
                        <li key={record._id} className="flex items-center justify-between gap-3">
                          <span className="min-w-0 truncate"><b>{record.studentFullName}</b> <span className="text-muted-foreground">{record.ugr}</span></span>
                          <span className="flex shrink-0 items-center gap-2">
                            <span className="text-muted-foreground">{new Date(record.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</span>
                            <Badge tone={record.status === 'LATE' ? 'warning' : 'success'}>{record.status}</Badge>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            </div>
          </Card>
        ) : (
          <Card title="Active QR" description="Open a session or select an open session below to show its QR code.">
            <p className="flex items-center gap-2 text-sm text-muted-foreground"><CheckCircle2 size={16} className="text-success" aria-hidden="true" /> No QR code on screen right now.</p>
          </Card>
        )}

        <Card title="Open sessions" description="Sessions currently accepting check-ins." bodyClassName="p-0 sm:p-0">
          {sessionsLoading ? (
            <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">Loading open sessions…</p>
          ) : openSessions.length === 0 ? (
            <p className="px-5 py-6 text-sm text-muted-foreground sm:px-6">No open sessions. Start one to let students check in.</p>
          ) : (
            <ul className="divide-y divide-border">
              {openSessions.map((session) => (
                <li key={session._id} className="flex flex-col gap-3 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                  <div className="min-w-0">
                    <p className="text-sm font-bold">{courseById.get(session.courseId)?.code ?? 'Course'} · {courseById.get(session.courseId)?.name ?? ''}</p>
                    <p className="mt-0.5 text-xs text-muted-foreground">
                      {classroomById.get(session.classroomId)?.name ?? 'Classroom'} · started {new Date(session.startsAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} · closes {new Date(session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </p>
                  </div>
                  <div className="flex shrink-0 gap-2">
                    <button type="button" onClick={() => { void showQr(session) }} disabled={busy} className="h-9 rounded-lg bg-primary px-3 text-xs font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">Show QR</button>
                    <button type="button" onClick={() => { void closeSession(session._id) }} disabled={busy} className="h-9 rounded-lg border border-border px-3 text-xs font-bold text-foreground hover:bg-muted disabled:opacity-50">Close</button>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  )
}
