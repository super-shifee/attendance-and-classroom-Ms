'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, Video, XCircle } from 'lucide-react'

type State = 'idle' | 'starting' | 'ready' | 'verifying' | 'failed' | 'verified' | 'submitting' | 'success'
type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string } }
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const runRef = useRef(0)
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [state, setState] = useState<State>('idle')
  const [message, setMessage] = useState('Start the camera to begin.')
  const [error, setError] = useState('')
  const [record, setRecord] = useState<RecordData | null>(null)
  const [verificationToken, setVerificationToken] = useState('')
  const [loading, setLoading] = useState(true)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    const run = ++runRef.current
    stopCamera(); setError(''); setState('starting'); setMessage('Requesting camera permission…')
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS and a supported browser.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user', width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (run !== runRef.current) return stream.getTracks().forEach((track) => track.stop())
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable.')
      streamRef.current = stream; video.srcObject = stream
      await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => video.videoWidth > 0 && video.videoHeight > 0 ? resolve() : reject(new Error('Camera returned an empty frame.')); video.onerror = () => reject(new Error('Camera preview failed.')) })
      await video.play()
      if (run === runRef.current) { setState('ready'); setMessage('Camera ready. Center your face and choose Verify face.') }
    } catch (cause) {
      if (run !== runRef.current) return
      stopCamera(); setState('failed'); setError(cause instanceof DOMException && cause.name === 'NotAllowedError' ? 'Camera permission was denied. Allow camera access and retry.' : cause instanceof Error ? cause.message : 'Camera could not start.')
    }
  }, [stopCamera])

  useEffect(() => { let cancelled = false; params.then(({ token: value }) => { if (cancelled) return; setToken(value); fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) }).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.'); setSession(data) }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.')).finally(() => setLoading(false)) }); return () => { cancelled = true; ++runRef.current; stopCamera() } }, [params, stopCamera])

  async function verifyFace() {
    const video = videoRef.current
    if (state !== 'ready' || !video || video.readyState < HTMLMediaElement.HAVE_CURRENT_DATA || video.videoWidth < 2) { setState('failed'); setError('The camera has no usable frame. Start the camera again.'); return }
    if (!name.trim() || !ugr.trim()) { setState('failed'); setError('Enter your full name and registration number before verifying.'); return }
    setState('verifying'); setError(''); setMessage('Checking the captured frame securely…')
    try {
      const canvas = document.createElement('canvas'); canvas.width = video.videoWidth; canvas.height = video.videoHeight
      canvas.getContext('2d')?.drawImage(video, 0, 0, canvas.width, canvas.height)
      const blob = await new Promise<Blob>((resolve, reject) => canvas.toBlob((value) => value ? resolve(value) : reject(new Error('The camera frame could not be captured.')), 'image/jpeg', 0.9))
      const body = new FormData(); body.append('image', blob, 'face.jpg'); body.append('token', token); body.append('fullName', name); body.append('ugr', ugr)
      const response = await fetch('/api/attendance/verify', { method: 'POST', body })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Face verification failed. Please try again.')
      setVerificationToken(data.verificationToken); setState('verified'); setMessage('Face verified successfully. You can now submit attendance.'); stopCamera()
    } catch (cause) { setState('failed'); setError(cause instanceof Error ? cause.message : 'Face verification failed. Please try again.') }
  }

  async function submit(event: React.FormEvent) { event.preventDefault(); if (state !== 'verified') { setError('Face verification must succeed before submitting attendance.'); return }; setState('submitting'); setError(''); try { const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, verificationToken, deviceInfo: navigator.userAgent }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.'); setRecord(data.record); setState('success'); stopCamera() } catch (cause) { setState('verified'); setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.') } }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc]"><LoaderCircle className="animate-spin" /></main>
  if (record) return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-emerald-600" /><h1 className="mt-5 text-2xl font-bold">Attendance taken successfully!</h1><p className="mt-4">{record.studentFullName} · {record.ugr}</p><p className="mt-2 text-sm text-slate-600">{record.courseCode} · {record.course}</p></section></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-slate-500">Secure classroom attendance</p></div></div><h1 className="text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{session.course?.code} · {session.course?.name}</b><span className="text-slate-500">{session.classroom?.name} · {session.classroom?.campus}</span><span className="text-slate-500">Lecturer: {session.lecturer?.name}</span></div>}<form onSubmit={submit} className="mt-6 grid gap-4"><label className="grid gap-2 font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} className="rounded-2xl border px-5 py-4" required /></label><label className="grid gap-2 font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value)} className="rounded-2xl border px-5 py-4" required /></label><button type="button" onClick={startCamera} disabled={state === 'starting' || state === 'submitting'} className="flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-4 font-bold text-white disabled:opacity-50"><Video className="size-5" />{state === 'starting' ? 'Starting camera…' : 'Start camera'}</button><div className="overflow-hidden rounded-3xl bg-black"><video ref={videoRef} className="aspect-[4/3] w-full object-cover" autoPlay playsInline muted aria-label="Live camera preview" /></div><button type="button" onClick={verifyFace} disabled={state !== 'ready'} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:opacity-50">{state === 'verifying' ? 'Verifying face…' : 'Verify face'}</button><p className="text-center text-sm text-slate-600">{message}</p>{error && <div className="flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-sm text-red-800"><XCircle className="mt-0.5 size-5 shrink-0" />{error}</div>}{state === 'failed' && <button type="button" onClick={startCamera} className="flex items-center justify-center gap-2 rounded-2xl border px-4 py-3 font-semibold"><RefreshCw className="size-4" />Retry verification</button>}<button type="submit" disabled={state !== 'verified' || state === 'submitting'} className="rounded-2xl bg-emerald-600 px-4 py-4 font-bold text-white disabled:opacity-50">Submit attendance</button></form></section></main>
}
