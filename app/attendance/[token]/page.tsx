'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { AlertCircle, Camera, CheckCircle2, LoaderCircle, ShieldCheck } from 'lucide-react'

type Session = { course?: { code?: string; name?: string }; lecturer?: { name?: string }; classroom?: { name?: string; campus?: string }; expiresAt: string }

type Result = { studentName: string; ugr: string; course: string; date: string; time: string; status: string }

export default function StudentAttendancePage({ params }: { params: Promise<{ token: string }> }) {
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [name, setName] = useState('')
  const [ugr, setUgr] = useState('')
  const [loading, setLoading] = useState(true)
  const [message, setMessage] = useState('')
  const [cameraOpen, setCameraOpen] = useState(false)
  const [faceStatus, setFaceStatus] = useState<'idle' | 'captured' | 'unavailable'>('idle')
  const [submitting, setSubmitting] = useState(false)
  const [result, setResult] = useState<Result | null>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => { params.then(({ token: value }) => { setToken(value); fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: value }) }).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error || 'This session is no longer available.'); setSession(data) }).catch((error) => setMessage(error.message)).finally(() => setLoading(false)) }) }, [params])
  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])

  const canVerify = useMemo(() => name.trim().length > 1 && ugr.trim().length > 2, [name, ugr])
  async function verifyFace() {
    setMessage('')
    if (!navigator.mediaDevices?.getUserMedia) { setFaceStatus('unavailable'); setMessage('Camera access is not available in this browser.'); return }
    try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }); streamRef.current = stream; setCameraOpen(true); if (videoRef.current) videoRef.current.srcObject = stream } catch { setFaceStatus('unavailable'); setMessage('Camera permission was denied or no camera is available.') }
  }
  function captureFace() { streamRef.current?.getTracks().forEach((track) => track.stop()); streamRef.current = null; setCameraOpen(false); setFaceStatus('unavailable'); setMessage('Face verification is not configured for this application. Attendance cannot be submitted until a biometric verification service is connected.') }
  async function submit() {
    setSubmitting(true); setMessage('')
    try { const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 })); const studentResponse = await fetch('/api/attendance/student', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, fullName: name, ugr }) }); const student = await studentResponse.json(); if (!studentResponse.ok) throw new Error(student.error || 'Student details could not be verified.'); const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, studentId: student.studentId, latitude: position.coords.latitude, longitude: position.coords.longitude, deviceInfo: navigator.userAgent, faceVerificationStatus: 'VERIFIED' }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Attendance could not be recorded.'); const checked = new Date(data.record.checkInTime); setResult({ studentName: data.record.studentFullName, ugr: data.record.ugr, course: data.record.course, date: checked.toLocaleDateString(), time: checked.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }), status: data.record.status }) } catch (error) { setMessage(error instanceof Error ? error.message : 'Attendance could not be recorded.') } finally { setSubmitting(false) }
  }

  if (loading) return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] text-[#171a2b]"><LoaderCircle className="animate-spin" /></main>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-lg"><div className="mb-8 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck /></div><div><b>Attendly</b><p className="text-xs text-[#858698]">Secure classroom attendance</p></div></div>{result ? <section className="rounded-3xl border border-[#d7efe5] bg-white p-7 shadow-sm"><CheckCircle2 className="size-12 text-[#269b77]" /><h1 className="mt-5 text-2xl font-bold">Attendance Taken Successfully!</h1><div className="mt-6 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><span className="text-[#858698]">Student</span><b className="mt-1 block">{result.studentName}</b></p><p><span className="text-[#858698]">UGR</span><b className="mt-1 block">{result.ugr}</b></p><p><span className="text-[#858698]">Course</span><b className="mt-1 block">{result.course}</b></p><p><span className="text-[#858698]">Date and time</span><b className="mt-1 block">{result.date} · {result.time}</b></p><p><span className="text-[#858698]">Status</span><b className="mt-1 block text-[#269b77]">{result.status}</b></p></div></section> : <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm sm:p-8"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Student attendance verification</p><h1 className="mt-2 text-2xl font-bold">Student Attendance Verification</h1>{session && <div className="mt-5 grid gap-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm"><p><b>{session.course?.code} · {session.course?.name}</b></p><p className="text-[#77798b]">{session.classroom?.name} · {session.classroom?.campus}</p>{session.lecturer?.name && <p className="text-[#77798b]">Lecturer: {session.lecturer.name}</p>}</div>}<div className="mt-6 flex flex-col gap-4"><label className="text-sm font-semibold">Full name<input value={name} onChange={(event) => setName(event.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#5046e5]" autoComplete="name" /></label><label className="text-sm font-semibold">University registration number<input value={ugr} onChange={(event) => setUgr(event.target.value.toUpperCase())} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm uppercase outline-none focus:border-[#5046e5]" autoComplete="off" /></label>{cameraOpen && <div className="overflow-hidden rounded-2xl bg-black"><video ref={videoRef} autoPlay playsInline muted className="aspect-video w-full object-cover" /><button onClick={captureFace} className="w-full bg-[#5046e5] py-3 text-sm font-bold text-white">Capture face</button></div>}{!cameraOpen && <button disabled={!canVerify} onClick={verifyFace} className="flex items-center justify-center gap-2 rounded-xl border border-[#5046e5] px-4 py-3 text-sm font-bold text-[#5046e5] disabled:cursor-not-allowed disabled:opacity-40"><Camera /> Verify face</button>}{faceStatus === 'captured' && <p className="text-sm text-[#b45309]">Camera capture complete. Biometric matching is required to enable production submission.</p>}{message && <p role="alert" className="flex items-start gap-2 rounded-xl bg-[#fff3f2] p-3 text-sm text-[#b42318]"><AlertCircle className="mt-0.5 size-4 shrink-0" />{message}</p>}<button disabled={submitting || faceStatus !== 'captured'} onClick={submit} className="rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:cursor-not-allowed disabled:opacity-40">{submitting ? 'Saving attendance…' : 'Submit attendance'}</button></div></section>}</div></main>
}

