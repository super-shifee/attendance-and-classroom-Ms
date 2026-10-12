'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, Video } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string }; expiresAt: string }
type Result = { studentName: string; ugr: string; course: string; classroom: string; date: string; time: string; status: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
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
    return () => { cancelled = true; streamRef.current?.getTracks().forEach((track) => track.stop()) }
  }, [params])

  const startCamera = useCallback(async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      setCameraMessage('Camera access is not supported by this browser. Use a current HTTPS browser.')
      setCameraState('error')
      return
    }
    streamRef.current?.getTracks().forEach((track) => track.stop())
    setCameraState('starting')
    setCameraMessage('')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      streamRef.current = stream
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable. Please try again.')
      video.srcObject = stream
      video.muted = true
      video.playsInline = true
      await video.play()
      setCameraState('ready')
    } catch (error) {
      streamRef.current?.getTracks().forEach((track) => track.stop())
      streamRef.current = null
      setCameraState('error')
      setCameraMessage(error instanceof DOMException && error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access in your browser settings, then try again.' : 'Camera could not start. Check that no other app is using it, then try again.')
    }
  }, [])

  function captureFace() {
    if (cameraState !== 'ready') return
    setCameraState('captured')
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (cameraState !== 'captured') { setMessage('Capture your face before submitting attendance.'); return }
    setSubmitting(true); setMessage('')
    try {
      const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, deviceInfo: navigator.userAgent }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.')
      const checked = new Date(data.record.checkInTime)
      setResult({ studentName: data.record.studentFullName, ugr: data.record.ugr, course: `${data.record.courseCode} · ${data.record.course}`, classroom: `${data.record.classroom} · ${data.record.campus}`, date: checked.toLocaleDateString(), time: checked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status: data.record.status })
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] text-[#171a2b]"><LoaderCircle className="animate-spin" /></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-lg"><div className="mb-8 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-[#858698]">Secure classroom attendance</p></div></div>{result ? <section role="status" className="rounded-3xl border border-[#d7efe5] bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-[#269b77]" /><h1 className="mt-5 text-2xl font-bold">Attendance Taken Successfully!</h1><div className="mt-6 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><span className="text-[#858698]">Student</span><b className="mt-1 block">{result.studentName}</b></p><p><span className="text-[#858698]">UGR</span><b className="mt-1 block">{result.ugr}</b></p><p><span className="text-[#858698]">Course</span><b className="mt-1 block">{result.course}</b></p><p><span className="text-[#858698]">Classroom</span><b className="mt-1 block">{result.classroom}</b></p><p><span className="text-[#858698]">Attendance time</span><b className="mt-1 block">{result.date} · {result.time}</b></p><p><span className="text-[#858698]">Status</span><b className="mt-1 block text-[#269b77]">{result.status}</b></p></div></section> : <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Student attendance verification</p><h1 className="mt-2 text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><b>{session.course?.code} · {session.course?.name}</b></p><p className="text-[#77798b]">{session.classroom?.name} · {session.classroom?.campus}</p>{session.lecturer?.name && <p className="text-[#77798b]">Lecturer: {session.lecturer.name}</p>}</div>}<form onSubmit={submit} className="mt-6 flex flex-col gap-4"><label className="text-sm font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} required className="mt-2 h-14 w-full rounded-2xl border border-[#e2e2e8] px-5 text-base outline-none focus:border-[#5046e5]" /></label><label className="text-sm font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value)} required className="mt-2 h-14 w-full rounded-2xl border border-[#e2e2e8] px-5 text-base outline-none focus:border-[#5046e5]" /></label><div className="overflow-hidden rounded-2xl border border-[#e2e2e8] bg-black"><video ref={videoRef} aria-label="Camera preview" className={`aspect-[4/3] w-full object-cover ${cameraState === 'ready' ? 'block' : 'hidden'}`} autoPlay muted playsInline /><div className={`flex aspect-[4/3] items-center justify-center text-center text-sm text-white ${cameraState === 'ready' ? 'hidden' : 'flex'}`}>{cameraState === 'captured' ? 'Face captured' : cameraState === 'starting' ? 'Starting camera…' : <><Video className="mr-2 size-5" />Camera preview</>}</div><button type="button" onClick={cameraState === 'ready' ? captureFace : startCamera} disabled={cameraState === 'starting'} className="flex h-16 w-full items-center justify-center gap-2 bg-[#5046e5] font-bold text-white disabled:opacity-70">{cameraState === 'starting' ? <><LoaderCircle className="size-5 animate-spin" />Starting camera…</> : cameraState === 'ready' ? 'Capture face' : cameraState === 'captured' ? <><RefreshCw className="size-5" />Capture again</> : 'Start camera'}</button></div>{cameraMessage && <p role="alert" className="rounded-2xl bg-[#fff1ef] p-4 text-sm text-[#98483f]"><AlertCircle className="mr-2 inline size-4" />{cameraMessage}</p>}{message && <p role="alert" className="rounded-2xl bg-[#fff1ef] p-4 text-sm text-[#98483f]"><AlertCircle className="mr-2 inline size-4" />{message}</p>}<button type="submit" disabled={submitting || cameraState !== 'captured'} className="h-14 rounded-2xl bg-[#5046e5] font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{submitting ? 'Submitting…' : 'Submit attendance'}</button></form></section>}</div></main>
}
