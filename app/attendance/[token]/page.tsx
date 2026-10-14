'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck, Video, XCircle } from 'lucide-react'

type VerificationState = 'idle' | 'starting_camera' | 'camera_ready' | 'verifying_face' | 'face_verified' | 'verification_failed' | 'submitting_attendance' | 'attendance_success'
type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string } }
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string; faceVerificationStatus: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const videoRef = useRef<HTMLVideoElement>(null)
  const canvasRef = useRef<HTMLCanvasElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const runRef = useRef(0)
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [loading, setLoading] = useState(true)
  const [state, setState] = useState<VerificationState>('idle')
  const [status, setStatus] = useState('Start the camera to begin face verification.')
  const [error, setError] = useState('')
  const [record, setRecord] = useState<RecordData | null>(null)

  const stopCamera = useCallback(() => { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; if (videoRef.current) videoRef.current.srcObject = null }, [])

  const startCamera = useCallback(async () => {
    const run = ++runRef.current
    stopCamera(); setError(''); setState('starting_camera'); setStatus('Requesting camera permission…')
    try {
      if (!window.isSecureContext || !navigator.mediaDevices?.getUserMedia) throw new Error('Camera access requires HTTPS and a supported browser.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (run !== runRef.current) return stream.getTracks().forEach((track) => track.stop())
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable.')
      streamRef.current = stream; video.srcObject = stream
      await new Promise<void>((resolve, reject) => { video.onloadedmetadata = () => video.videoWidth > 0 ? resolve() : reject(new Error('Camera returned an empty video stream.')); video.onerror = () => reject(new Error('Camera preview failed to load.')) })
      await video.play(); if (run === runRef.current) { setState('camera_ready'); setStatus('Camera ready. Center your face, then verify.') }
    } catch (cause) { if (run !== runRef.current) return; stopCamera(); setState('verification_failed'); setError(cause instanceof DOMException && cause.name === 'NotAllowedError' ? 'Camera permission was denied. Allow it in browser settings and retry.' : cause instanceof Error ? cause.message : 'Camera could not start. Retry.') }
  }, [stopCamera])

  useEffect(() => { let cancelled = false; params.then(({ token: value }) => { if (cancelled) return; setToken(value); fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) }).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.'); setSession(data) }).catch((cause) => setError(cause instanceof Error ? cause.message : 'Attendance session is unavailable.')).finally(() => setLoading(false)) }); return () => { cancelled = true; ++runRef.current; stopCamera() } }, [params, stopCamera])

  async function verifyFace() {
    const video = videoRef.current; const canvas = canvasRef.current
    if (state !== 'camera_ready' || !video || !canvas || video.videoWidth < 2) return
    setState('verifying_face'); setError(''); setStatus('Capturing frame and checking face…')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    const context = canvas.getContext('2d'); if (!context) return setState('verification_failed')
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    if (!pixels.some((value, index) => index % 4 !== 3 && value > 8)) { setState('verification_failed'); setError('The camera frame is empty. Improve lighting and retry.'); return }
    setState('verification_failed'); setError('Face verification is not configured on this deployment. Attendance cannot be submitted until a real face-verification provider is connected.')
  }

  async function submit(event: React.FormEvent) { event.preventDefault(); if (state !== 'face_verified') return setError('Verify your face before submitting attendance.'); setState('submitting_attendance'); setError(''); try { const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, faceVerified: true, deviceInfo: navigator.userAgent }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.'); setRecord(data.record); setState('attendance_success'); stopCamera() } catch (cause) { setState('face_verified'); setError(cause instanceof Error ? cause.message : 'Attendance could not be recorded.') } }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc]"><LoaderCircle className="animate-spin" /></main>
  if (record) return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-emerald-600" /><h1 className="mt-5 text-2xl font-bold">Attendance taken successfully!</h1><p className="mt-4">{record.studentFullName} · {record.ugr}</p><p className="mt-2 text-sm text-slate-600">{record.courseCode} · {record.course}</p></section></main>
  const cameraActive = state === 'camera_ready' || state === 'verifying_face' || state === 'face_verified'
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-slate-500">Secure classroom attendance</p></div></div><h1 className="text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{session.course?.code} · {session.course?.name}</b><span className="text-slate-500">{session.classroom?.name} · {session.classroom?.campus}</span><span className="text-slate-500">Lecturer: {session.lecturer?.name}</span></div>}<form onSubmit={submit} className="mt-6 grid gap-4"><label className="grid gap-2 font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="name" required /></label><label className="grid gap-2 font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="off" required /></label><button type="button" onClick={startCamera} disabled={state === 'starting_camera' || state === 'submitting_attendance'} className="flex items-center justify-center gap-2 rounded-2xl bg-slate-900 px-4 py-4 font-bold text-white disabled:opacity-50"><Video className="size-5" />{state === 'starting_camera' ? 'Starting camera…' : cameraActive ? 'Restart camera' : 'Start camera'}</button><div className="overflow-hidden rounded-3xl bg-black"><video ref={videoRef} className="aspect-[4/3] w-full object-cover" autoPlay playsInline muted aria-label="Live camera preview" /><canvas ref={canvasRef} className="hidden" /></div><button type="button" onClick={verifyFace} disabled={state !== 'camera_ready'} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:opacity-50">{state === 'verifying_face' ? 'Verifying face…' : 'Verify face'}</button><p className="flex items-center gap-2 text-sm text-slate-600">{state === 'face_verified' ? <CheckCircle2 className="size-5 text-emerald-600" /> : state === 'verification_failed' ? <XCircle className="size-5 text-rose-600" /> : null}{status}</p>{error && <div className="rounded-2xl bg-rose-50 p-4 text-sm text-rose-800">{error}</div>}<button type="submit" disabled={state !== 'face_verified'} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:opacity-40">{state === 'submitting_attendance' ? 'Submitting attendance…' : 'Submit attendance'}</button></form></section></main>
}
