'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, Video } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string }; expiresAt: string }
type Result = { studentName: string; ugr: string; course: string; classroom: string; date: string; time: string; status: string }

type CameraError = DOMException & { name: string }

function cameraErrorMessage(error: unknown) {
  const name = (error as CameraError)?.name
  if (name === 'NotAllowedError' || name === 'SecurityError') return 'Camera permission was denied. Allow camera access for this site, then retry.'
  if (name === 'NotFoundError' || name === 'DevicesNotFoundError') return 'No camera was found on this device.'
  if (name === 'NotReadableError' || name === 'TrackStartError') return 'The camera is already in use by another app. Close it and retry.'
  if (name === 'OverconstrainedError') return 'This camera does not support the requested settings. Try again.'
  return 'Camera could not start. Check that this page is using HTTPS and retry.'
}

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const cameraRunRef = useRef(0)
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [loading, setLoading] = useState(true)
  const [cameraState, setCameraState] = useState<'idle' | 'starting' | 'ready' | 'captured' | 'error'>('idle')
  const [cameraMessage, setCameraMessage] = useState('')
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [result, setResult] = useState<Result | null>(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    const run = ++cameraRunRef.current
    stopCamera()
    setCameraState('starting')
    setCameraMessage('Requesting camera access…')
    if (!window.isSecureContext) {
      setCameraState('error')
      setCameraMessage('Camera access requires a secure HTTPS connection. Open the secure attendance link and retry.')
      return
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraState('error')
      setCameraMessage('Camera access is not supported by this browser. Use current Chrome, Safari, or Edge.')
      return
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (run !== cameraRunRef.current) { stream.getTracks().forEach((track) => track.stop()); return }
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable.')
      streamRef.current = stream
      video.srcObject = stream
      video.autoplay = true
      video.playsInline = true
      video.muted = true
      await new Promise<void>((resolve, reject) => {
        const ready = () => video.videoWidth > 0 && video.videoHeight > 0 ? resolve() : undefined
        video.onloadedmetadata = ready
        video.onerror = () => reject(new Error('Camera preview failed to load.'))
        if (video.readyState >= HTMLMediaElement.HAVE_METADATA) ready()
      })
      await video.play()
      if (run === cameraRunRef.current) { setCameraState('ready'); setCameraMessage('Camera ready. You may capture an image or submit attendance.') }
    } catch (error) {
      if (run !== cameraRunRef.current) return
      stopCamera()
      setCameraState('error')
      setCameraMessage(cameraErrorMessage(error))
    }
  }, [stopCamera])

  useEffect(() => {
    let cancelled = false
    params.then(({ token: value }) => {
      if (cancelled) return
      setToken(value)
      fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) })
        .then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'This session is no longer available.'); setSession(data) })
        .catch((error) => setMessage(error instanceof Error ? error.message : 'This session is no longer available.'))
        .finally(() => setLoading(false))
    })
    startCamera()
    return () => { cancelled = true; ++cameraRunRef.current; stopCamera() }
  }, [params, startCamera, stopCamera])

  function captureFace() {
    if (cameraState !== 'ready') return
    setCameraState('captured')
    setCameraMessage('Image captured. Attendance can be submitted.')
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim() || !ugr.trim()) { setMessage('Enter your full name and university registration number.'); return }
    setSubmitting(true); setMessage('')
    try {
      const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, deviceInfo: navigator.userAgent }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      const checked = new Date(data.record.checkInTime)
      setResult({ studentName: data.record.studentFullName, ugr: data.record.ugr, course: `${data.record.courseCode} · ${data.record.course}`, classroom: `${data.record.classroom} · ${data.record.campus}`, date: checked.toLocaleDateString(), time: checked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status: data.record.status })
      stopCamera()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] text-[#171a2b]"><LoaderCircle className="animate-spin" /></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-lg"><div className="mb-8 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-[#858698]">Secure classroom attendance</p></div></div>{result ? <section role="status" className="rounded-3xl border border-[#d7efe5] bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-[#269b77]" /><h1 className="mt-5 text-2xl font-bold">Attendance Taken Successfully!</h1><div className="mt-6 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><span className="text-[#858698]">Student</span><b className="mt-1 block">{result.studentName}</b></p><p><span className="text-[#858698]">UGR</span><b className="mt-1 block">{result.ugr}</b></p><p><span className="text-[#858698]">Course</span><b className="mt-1 block">{result.course}</b></p><p><span className="text-[#858698]">Classroom</span><b className="mt-1 block">{result.classroom}</b></p><p><span className="text-[#858698]">Attendance time</span><b className="mt-1 block">{result.date} · {result.time}</b></p><p><span className="text-[#858698]">Status</span><b className="mt-1 block text-[#269b77]">{result.status}</b></p></div></section> : <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Student attendance verification</p><h1 className="mt-2 text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><b>{session.course?.code} · {session.course?.name}</b></p><p className="text-[#77798b]">{session.classroom?.name} · {session.classroom?.campus}</p>{session.lecturer?.name && <p className="text-[#77798b]">Lecturer: {session.lecturer.name}</p>}</div>}<form onSubmit={submit} className="mt-6 flex flex-col gap-4"><label className="text-sm font-bold">Full name<input value={name} onChange={(e) => setName(e.target.value)} className="mt-2 w-full rounded-2xl border border-[#e5e5eb] px-5 py-4 font-normal outline-none focus:border-[#5046e5]" autoComplete="name" required /></label><label className="text-sm font-bold">University registration number<input value={ugr} onChange={(e) => setUgr(e.target.value)} className="mt-2 w-full rounded-2xl border border-[#e5e5eb] px-5 py-4 font-normal uppercase outline-none focus:border-[#5046e5]" autoComplete="off" required /></label><div className="overflow-hidden rounded-3xl border border-[#e5e5eb] bg-[#111827]"><div className="relative aspect-video w-full bg-[#111827]">{cameraState !== 'error' ? <video ref={videoRef} autoPlay playsInline muted className={`h-full w-full object-cover ${cameraState === 'starting' ? 'opacity-40' : ''}`} aria-label="Live camera preview" /> : <div className="flex h-full min-h-48 flex-col items-center justify-center gap-3 px-6 text-center text-white"><Video className="size-9 text-[#aaa7f5]" /><p className="text-sm">Camera preview unavailable</p></div>}{cameraState === 'starting' && <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 text-sm font-semibold text-white"><LoaderCircle className="animate-spin" />Starting camera…</div>}</div><button type="button" onClick={captureFace} disabled={cameraState !== 'ready'} className="flex w-full items-center justify-center gap-2 bg-[#5046e5] px-4 py-4 font-bold text-white disabled:cursor-not-allowed disabled:bg-[#aaa7f5]">{cameraState === 'starting' ? <><LoaderCircle className="size-5 animate-spin" />Starting camera</> : cameraState === 'captured' ? <><CheckCircle2 className="size-5" />Face captured</> : 'Capture face'}</button></div>{cameraMessage && <div className={`flex items-start gap-2 rounded-2xl px-4 py-3 text-sm ${cameraState === 'error' ? 'bg-[#fff1ef] text-[#98443d]' : 'bg-[#f1f0ff] text-[#5046e5]'}`} role={cameraState === 'error' ? 'alert' : 'status'}><AlertCircle className="mt-0.5 size-4 shrink-0" /><span>{cameraMessage}</span></div>}{cameraState === 'error' && <button type="button" onClick={startCamera} className="flex items-center justify-center gap-2 rounded-2xl border border-[#d9d7fb] px-4 py-3 text-sm font-bold text-[#5046e5]"><RefreshCw className="size-4" />Retry camera</button>}{message && <p role="alert" className="rounded-2xl bg-[#fff1ef] px-4 py-3 text-sm text-[#98443d]">{message}</p>}<button type="submit" disabled={submitting || !name.trim() || !ugr.trim()} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:cursor-not-allowed disabled:bg-[#aaa7f5]">{submitting ? 'Submitting attendance…' : 'Submit attendance'}</button></form></section>}</div></main>
}
