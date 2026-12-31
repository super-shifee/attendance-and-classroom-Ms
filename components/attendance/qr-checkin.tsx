'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Link from 'next/link'
import { Camera, CheckCircle2, LoaderCircle, QrCode, ShieldCheck, Square } from 'lucide-react'
import { Badge, Card } from '@/components/ui-kit'

type SessionInfo = {
  valid: boolean
  sessionId: string
  course?: { code?: string; name?: string }
  lecturer?: { name?: string }
  classroom?: { name?: string; campus?: string }
  expiresAt?: string
}
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string; status?: string }

function extractToken(value: string) {
  const trimmed = value.trim()
  if (!trimmed) return ''
  try {
    const url = new URL(trimmed)
    const parts = url.pathname.split('/').filter(Boolean)
    const index = parts.indexOf('attendance')
    const fromPath = index >= 0 ? parts[index + 1] : ''
    return decodeURIComponent(fromPath || url.searchParams.get('token') || '')
  } catch {
    const parts = trimmed.split('/').filter(Boolean)
    return parts.at(-1) ?? trimmed
  }
}

export default function QrCheckin({ student, initialToken = '' }: { student: { fullName: string; ugr: string }; initialToken?: string }) {
  const [value, setValue] = useState(initialToken)
  const [token, setToken] = useState('')
  const [session, setSession] = useState<SessionInfo | null>(null)
  const [record, setRecord] = useState<RecordData | null>(null)
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [scanning, setScanning] = useState(false)
  const [scanNotice, setScanNotice] = useState('')
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
    setScanning(false)
  }, [])

  const verify = useCallback(async (rawValue: string) => {
    const nextToken = extractToken(rawValue)
    if (nextToken.length < 20) {
      setSession(null)
      setError('That does not look like an attendance link. Paste the full link from the QR code or scan the code instead.')
      return
    }
    setError('')
    setRecord(null)
    setLoading(true)
    try {
      const response = await fetch('/api/attendance/validate', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token: nextToken }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'This attendance link is not valid.')
      setToken(nextToken)
      setValue(rawValue)
      setSession(data)
    } catch (cause) {
      setSession(null)
      setError(cause instanceof Error ? cause.message : 'This attendance link is not valid.')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    if (initialToken) void verify(initialToken)
  }, [initialToken, verify])

  useEffect(() => () => stopCamera(), [stopCamera])

  async function startCamera() {
    setScanNotice('')
    const Detector = (window as unknown as { BarcodeDetector?: new (options: { formats: string[] }) => { detect: (source: CanvasImageSource) => Promise<Array<{ rawValue: string }>> } }).BarcodeDetector
    if (!Detector || !navigator.mediaDevices?.getUserMedia) {
      setScanNotice('This browser cannot scan QR codes with the camera. Paste the attendance link below instead.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'environment' } })
      streamRef.current = stream
      if (videoRef.current) {
        videoRef.current.srcObject = stream
        await videoRef.current.play()
      }
      setScanning(true)
      const detector = new Detector({ formats: ['qr_code'] })
      const tick = async () => {
        if (!streamRef.current || !videoRef.current) return
        try {
          const codes = await detector.detect(videoRef.current)
          const raw = codes?.[0]?.rawValue
          if (raw) {
            stopCamera()
            void verify(String(raw))
            return
          }
        } catch { /* keep scanning until a code is detected */ }
        window.setTimeout(() => { void tick() }, 300)
      }
      void tick()
    } catch {
      stopCamera()
      setScanNotice('Camera access was not available. Allow camera permission in the browser or paste the attendance link instead.')
    }
  }

  async function submit() {
    setSubmitting(true)
    setError('')
    try {
      const response = await fetch('/api/attendance/submit', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ token, deviceInfo: navigator.userAgent.slice(0, 300) }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      setRecord(data.record)
      setSession(null)
      setToken('')
      setValue('')
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.')
    } finally {
      setSubmitting(false)
    }
  }

  if (record) {
    return (
      <Card className="mx-auto max-w-lg text-center">
        <CheckCircle2 className="mx-auto size-12 text-success" aria-hidden="true" />
        <h2 className="mt-4 font-heading text-2xl font-bold tracking-tight">Attendance recorded</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          {record.studentFullName} · {record.ugr}
        </p>
        <p className="mt-1 text-sm font-semibold">
          {record.courseCode} · {record.course}
        </p>
        {record.status && <Badge tone={record.status === 'LATE' ? 'warning' : 'success'} className="mt-3">{record.status}</Badge>}
        <div className="mt-6 flex flex-col justify-center gap-2 sm:flex-row">
          <button type="button" onClick={() => setRecord(null)} className="h-11 rounded-xl border border-border px-4 text-sm font-bold text-primary hover:bg-accent">
            Check in to another session
          </button>
          <Link href="/student/attendance" className="inline-flex h-11 items-center justify-center rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
            View my attendance
          </Link>
        </div>
      </Card>
    )
  }

  return (
    <div className="grid items-start gap-6 lg:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
      <Card title="Scan the lecturer's QR code" description="Point your camera at the code shown in class, or paste the attendance link if scanning is not available.">
        <div className="relative overflow-hidden rounded-2xl border border-border bg-foreground/95">
          <video ref={videoRef} playsInline muted className={`aspect-video w-full object-cover ${scanning ? '' : 'hidden'}`} />
          {!scanning && (
            <div className="flex aspect-video flex-col items-center justify-center gap-3 p-6 text-center text-background">
              <span className="grid size-12 place-items-center rounded-2xl bg-primary text-primary-foreground"><QrCode size={24} aria-hidden="true" /></span>
              <p className="max-w-xs text-sm text-background/75">The camera stays on this device. Only the QR link is sent to Attendly.</p>
            </div>
          )}
        </div>
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {scanning ? (
            <button type="button" onClick={stopCamera} className="flex h-11 items-center gap-2 rounded-xl border border-border px-4 text-sm font-bold text-foreground hover:bg-muted">
              <Square size={15} aria-hidden="true" /> Stop camera
            </button>
          ) : (
            <button type="button" onClick={startCamera} className="flex h-11 items-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90">
              <Camera size={16} aria-hidden="true" /> Scan with camera
            </button>
          )}
        </div>
        {scanNotice && <p role="status" className="mt-3 rounded-xl bg-warning/10 px-4 py-3 text-xs leading-5 text-warning">{scanNotice}</p>}

        <div className="my-5 flex items-center gap-3 text-[11px] font-bold uppercase tracking-[.14em] text-muted-foreground">
          <span className="h-px flex-1 bg-border" /> or paste the link <span className="h-px flex-1 bg-border" />
        </div>

        <form
          onSubmit={(event) => { event.preventDefault(); void verify(value) }}
          className="flex flex-col gap-3 sm:flex-row"
        >
          <label className="sr-only" htmlFor="attendance-link">Attendance link or code</label>
          <input
            id="attendance-link"
            value={value}
            onChange={(event) => setValue(event.target.value)}
            placeholder="https://…/attendance/…"
            autoComplete="off"
            className="h-11 min-w-0 flex-1 rounded-xl border border-input bg-card px-3.5 text-sm outline-none focus:border-primary focus:ring-2 focus:ring-primary/15"
          />
          <button type="submit" disabled={loading || !value.trim()} className="flex h-11 items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
            {loading && <LoaderCircle size={15} className="animate-spin" aria-hidden="true" />}
            {loading ? 'Checking…' : 'Check link'}
          </button>
        </form>
        {error && <p role="alert" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
      </Card>

      <div className="flex flex-col gap-4">
        <Card title="Signing in as">
          <div className="flex items-center gap-3">
            <span className="grid size-10 place-items-center rounded-xl bg-secondary text-secondary-foreground"><ShieldCheck size={18} aria-hidden="true" /></span>
            <div>
              <p className="text-sm font-bold">{student.fullName}</p>
              <p className="text-xs text-muted-foreground">{student.ugr}</p>
            </div>
          </div>
          <p className="mt-3 text-xs leading-5 text-muted-foreground">
            Your name and registration number are taken from your signed-in account and cannot be changed here, so nobody else can check in for you.
          </p>
        </Card>

        {session && (
          <Card title="Attendance session" description="Confirm that this is your class before submitting.">
            <dl className="flex flex-col gap-2 text-sm">
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Course</dt><dd className="text-right font-semibold">{session.course?.code} · {session.course?.name}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Lecturer</dt><dd className="text-right font-semibold">{session.lecturer?.name || '—'}</dd></div>
              <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Room</dt><dd className="text-right font-semibold">{session.classroom?.name}{session.classroom?.campus ? ` · ${session.classroom.campus}` : ''}</dd></div>
              {session.expiresAt && <div className="flex justify-between gap-3"><dt className="text-muted-foreground">Closes</dt><dd className="text-right font-semibold">{new Date(session.expiresAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</dd></div>}
            </dl>
            {error && <p role="alert" className="mt-3 rounded-xl bg-destructive/10 px-4 py-3 text-sm text-destructive">{error}</p>}
            <button type="button" onClick={submit} disabled={submitting} className="mt-4 flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 text-sm font-bold text-primary-foreground hover:bg-primary/90 disabled:opacity-50">
              {submitting && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />}
              {submitting ? 'Recording attendance…' : 'Confirm attendance'}
            </button>
          </Card>
        )}
      </div>
    </div>
  )
}
