'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import { AlertCircle, CheckCircle2, LoaderCircle, RefreshCw, ShieldCheck } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string } }
type RecordData = { studentFullName: string; ugr: string; courseCode: string; course: string; classroom: string; campus: string; checkInTime: string; status: string; faceVerificationStatus: string }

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
  const [camera, setCamera] = useState<'starting' | 'ready' | 'captured' | 'error'>('starting')
  const [cameraMessage, setCameraMessage] = useState('Starting camera…')
  const [faceCaptured, setFaceCaptured] = useState(false)
  const [submitting, setSubmitting] = useState(false)
  const [message, setMessage] = useState('')
  const [record, setRecord] = useState<RecordData | null>(null)

  const stopCamera = useCallback(() => {
    streamRef.current?.getTracks().forEach((track) => track.stop())
    streamRef.current = null
    if (videoRef.current) videoRef.current.srcObject = null
  }, [])

  const startCamera = useCallback(async () => {
    const run = ++runRef.current
    stopCamera()
    setCamera('starting'); setFaceCaptured(false); setCameraMessage('Requesting camera access…')
    try {
      if (!window.isSecureContext) throw new Error('Camera access requires a secure HTTPS connection.')
      if (!navigator.mediaDevices?.getUserMedia) throw new Error('This browser does not support camera access.')
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'user' }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false })
      if (run !== runRef.current) return stream.getTracks().forEach((track) => track.stop())
      const video = videoRef.current
      if (!video) throw new Error('Camera preview is unavailable.')
      streamRef.current = stream; video.srcObject = stream; video.autoplay = true; video.playsInline = true; video.muted = true
      await new Promise<void>((resolve, reject) => { const ready = () => video.videoWidth > 0 && video.videoHeight > 0 ? resolve() : undefined; video.onloadedmetadata = ready; video.onerror = () => reject(new Error('Camera preview failed to load.')); if (video.readyState >= 1) ready() })
      await video.play()
      if (run === runRef.current) { setCamera('ready'); setCameraMessage('Camera ready. Center your face, then capture.') }
    } catch (error) {
      if (run !== runRef.current) return
      stopCamera(); setCamera('error'); setCameraMessage(error instanceof DOMException && error.name === 'NotAllowedError' ? 'Camera permission was denied. Allow access, then retry.' : error instanceof Error ? error.message : 'Camera could not start. Retry.')
    }
  }, [stopCamera])

  useEffect(() => { let cancelled = false; params.then(({ token: value }) => { if (cancelled) return; setToken(value); fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) }).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance session is unavailable.'); setSession(data) }).catch((error) => setMessage(error instanceof Error ? error.message : 'Attendance session is unavailable.')).finally(() => setLoading(false)) }); startCamera(); return () => { cancelled = true; ++runRef.current; stopCamera() } }, [params, startCamera, stopCamera])

  function captureFace() {
    const video = videoRef.current; const canvas = canvasRef.current
    if (camera !== 'ready' || !video || !canvas || video.videoWidth < 2 || video.videoHeight < 2) return setCameraMessage('The camera frame is not ready. Retry camera startup.')
    canvas.width = video.videoWidth; canvas.height = video.videoHeight
    const context = canvas.getContext('2d'); if (!context) return setCameraMessage('Unable to capture a camera frame. Retry.')
    context.drawImage(video, 0, 0, canvas.width, canvas.height)
    const pixels = context.getImageData(0, 0, canvas.width, canvas.height).data
    let total = 0; for (let index = 0; index < pixels.length; index += 4) total += pixels[index] + pixels[index + 1] + pixels[index + 2]
    if (total === 0) return setCameraMessage('The captured frame is empty. Improve lighting and retry.')
    setFaceCaptured(true); setCamera('captured'); setCameraMessage('Face image captured. No face-verification service is configured, so status will remain not verified.')
  }

  async function submit(event: React.FormEvent) { event.preventDefault(); if (!name.trim() || !ugr.trim()) return setMessage('Enter your full name and university registration number.'); setSubmitting(true); setMessage(''); try { const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr, faceCaptured, deviceInfo: navigator.userAgent }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.'); setRecord(data.record); stopCamera() } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) } }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc]"><LoaderCircle className="animate-spin" /></main>
  if (record) return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-emerald-600" /><h1 className="mt-5 text-2xl font-bold">Attendance taken successfully.</h1><p className="mt-4">{record.studentFullName} · {record.ugr}</p><p className="mt-2 text-sm text-slate-600">{record.courseCode} · {record.course}</p><p className="mt-2 text-sm text-slate-600">Face verification: {record.faceVerificationStatus}</p></section></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b]"><section className="mx-auto max-w-lg rounded-3xl border bg-white p-6 shadow-sm sm:p-8"><div className="mb-6 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-slate-500">Secure classroom attendance</p></div></div><h1 className="text-2xl font-bold">Student Attendance</h1>{session && <div className="mt-5 grid gap-2 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><b>{session.course?.code} · {session.course?.name}</b><span className="text-slate-500">{session.classroom?.name} · {session.classroom?.campus}</span><span className="text-slate-500">Lecturer: {session.lecturer?.name}</span></div>}<form onSubmit={submit} className="mt-6 grid gap-4"><label className="grid gap-2 font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="name" /></label><label className="grid gap-2 font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value)} className="rounded-2xl border px-5 py-4" autoComplete="off" /></label><div className="overflow-hidden rounded-3xl bg-black"><video ref={videoRef} className="aspect-[4/3] w-full object-cover" autoPlay playsInline muted aria-label="Live camera preview" /><canvas ref={canvasRef} className="hidden" /><button type="button" onClick={camera === 'error' ? startCamera : camera === 'captured' ? startCamera : captureFace} className="flex w-full items-center justify-center gap-2 bg-[#5046e5] px-4 py-4 font-bold text-white">{camera === 'error' ? <><RefreshCw className="size-5" />Retry camera</> : camera === 'captured' ? <><RefreshCw className="size-5" />Capture again</> : camera === 'starting' ? 'Starting camera…' : 'Capture face'}</button></div><p className="text-sm text-slate-600">{cameraMessage}</p>{message && <p role="alert" className="flex items-start gap-2 rounded-2xl bg-red-50 p-4 text-red-800"><AlertCircle className="mt-0.5 size-4 shrink-0" />{message}</p>}<button disabled={submitting} className="rounded-2xl bg-[#5046e5] px-4 py-4 font-bold text-white disabled:opacity-50">{submitting ? 'Submitting…' : 'Submit attendance'}</button></form></section></main>
}
