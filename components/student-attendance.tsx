'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, ChevronRight, MapPin, QrCode, ScanLine, ShieldCheck, UserRound, XCircle } from 'lucide-react'

type Step = 'scan' | 'identity' | 'face' | 'success'
type Session = { sessionId: string; course?: { code?: string; name?: string }; classroom?: { name?: string; campus?: string }; expiresAt?: string }

export default function StudentAttendance() {
  const [step, setStep] = useState<Step>('scan')
  const [token, setToken] = useState('')
  const [session, setSession] = useState<Session | null>(null)
  const [ugr, setUgr] = useState('')
  const [student, setStudent] = useState<any>(null)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const [record, setRecord] = useState<any>(null)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])

  async function validateQr() {
    setBusy(true); setMessage('Validating QR Code...')
    try {
      const response = await fetch('/api/attendance/qr/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token: token.trim() }) })
      const data = await response.json()
      if (!response.ok) throw new Error(response.status === 410 ? 'QR Code Expired' : 'Invalid QR Code')
      setSession(data); setMessage(''); setStep('identity')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Invalid QR Code') } finally { setBusy(false) }
  }

  async function verifyUgr() {
    if (!session) return
    setBusy(true); setMessage('Verifying UGR...')
    try {
      const response = await fetch('/api/attendance/verify-ugr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ugr: ugr.trim(), sessionId: session.sessionId }) })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error ?? 'Invalid UGR Number')
      setStudent(data.student); setMessage(''); setStep('face'); await startCamera()
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Invalid UGR Number') } finally { setBusy(false) }
  }

  async function startCamera() {
    try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }); streamRef.current = stream; if (videoRef.current) videoRef.current.srcObject = stream; setCameraReady(true) } catch { setMessage('Camera access is required for face verification.') }
  }

  async function verifyFaceAndRecord() {
    if (!session || !student || !cameraReady) return
    setBusy(true); setMessage('Verifying identity...')
    try {
      const faceResponse = await fetch('/api/attendance/verify-face', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ sessionId: session.sessionId, studentId: student._id, cameraReady: true }) })
      const faceData = await faceResponse.json(); if (!faceResponse.ok) throw new Error(faceData.error ?? 'Face verification failed. Please try again.')
      setMessage('Recording attendance...')
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 }))
      const response = await fetch('/api/attendance/record', { method: 'POST', headers: { 'Content-Type': 'application/json', 'x-student-id': student._id }, body: JSON.stringify({ token, studentId: student._id, latitude: position.coords.latitude, longitude: position.coords.longitude, faceVerificationStatus: 'VERIFIED', deviceInfo: navigator.userAgent }) })
      const data = await response.json(); if (!response.ok) throw new Error(data.error ?? 'Unable to record attendance')
      setRecord(data.record); streamRef.current?.getTracks().forEach((track) => track.stop()); setStep('success'); setMessage('')
    } catch (error) { setMessage(error instanceof Error ? error.message : 'Unable to record attendance') } finally { setBusy(false) }
  }

  const details = session && <div className="rounded-2xl border border-[#e8e9f1] bg-[#fafaff] p-4 text-sm"><p className="font-bold">{session.course?.name ?? 'Course'} <span className="font-normal text-[#77798b]">· {session.course?.code}</span></p><p className="mt-1 text-xs text-[#77798b]">{session.classroom?.name} · {session.classroom?.campus}</p></div>
  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-6 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-lg"><header className="mb-8 flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-[#5046e5] text-white"><ShieldCheck size={21}/></div><div><b>Attendly</b><p className="text-[10px] uppercase tracking-[.18em] text-[#9b9daf]">Student attendance</p></div></header>{step === 'scan' && <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><div className="mb-7"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Check in securely</p><h1 className="mt-2 text-3xl font-bold">Scan classroom QR</h1><p className="mt-2 text-sm leading-6 text-[#77798b]">Scan the dynamic code displayed by your lecturer, or paste its secure token below.</p></div><div className="flex aspect-square items-center justify-center rounded-2xl border-2 border-dashed border-[#c9c7fc] bg-[#f8f7ff]"><ScanLine className="size-20 text-[#5046e5]" strokeWidth={1}/></div><label className="mt-6 block text-xs font-bold">QR token<input value={token} onChange={(e)=>setToken(e.target.value)} placeholder="Paste token from QR code" className="mt-2 w-full rounded-xl border border-[#dfe0ea] px-4 py-3 text-sm outline-none focus:border-[#5046e5]"/></label><button disabled={!token || busy} onClick={validateQr} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Validating...' : 'Validate QR'}<ChevronRight size={17}/></button><p className="mt-4 flex items-center gap-2 text-xs text-[#77798b]"><QrCode size={15}/> Tokens are short-lived and single-session aware.</p></section>}{step === 'identity' && <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><StepHeader icon={<UserRound/>} title="Verify Your Identity" text="Enter your UGR number to confirm your enrollment."/>{details}<label className="mt-6 block text-xs font-bold">UGR Number<input value={ugr} onChange={(e)=>setUgr(e.target.value)} placeholder="UGR123456" className="mt-2 w-full rounded-xl border border-[#dfe0ea] px-4 py-3 text-sm uppercase outline-none focus:border-[#5046e5]"/></label><button disabled={!ugr || busy} onClick={verifyUgr} className="mt-4 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Verifying UGR...' : 'Continue'}</button></section>}{step === 'face' && <section className="rounded-3xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><StepHeader icon={<Camera/>} title="Face Verification" text="Position your face inside the frame and look directly at the camera."/><div className="relative mt-6 overflow-hidden rounded-2xl bg-[#161827]"><video ref={videoRef} autoPlay muted playsInline className="aspect-[4/3] w-full object-cover"/><div className="pointer-events-none absolute inset-[15%] rounded-[45%] border-2 border-[#b9b6ff]"/></div><ul className="mt-5 flex flex-col gap-2 text-xs text-[#77798b]"><li>Make sure your face is clearly visible.</li><li>Remove anything blocking your face.</li><li>Camera access is used only for this verification step.</li></ul><button disabled={!cameraReady || busy} onClick={verifyFaceAndRecord} className="mt-5 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Verifying identity...' : 'Verify and record attendance'}</button></section>}{step === 'success' && <section className="rounded-3xl border border-[#d7f1e7] bg-white p-6 text-center shadow-sm"><CheckCircle2 className="mx-auto size-16 text-[#269b77]"/><p className="mt-5 text-[11px] font-bold uppercase tracking-[.17em] text-[#269b77]">Confirmed by database</p><h1 className="mt-2 text-3xl font-bold">Attendance Taken Successfully</h1><p className="mt-2 text-sm text-[#77798b]">Your attendance has been recorded successfully.</p><div className="mt-7 rounded-2xl bg-[#f7f8fc] p-5 text-left text-sm"><p><span className="text-[#77798b]">Student:</span> <b>{record?.studentFullName ?? student?.fullName}</b></p><p className="mt-3"><span className="text-[#77798b]">UGR:</span> <b>{record?.ugr ?? student?.ugr}</b></p><p className="mt-3"><span className="text-[#77798b]">Course:</span> <b>{record?.course ?? session?.course?.name}</b></p><p className="mt-3"><span className="text-[#77798b]">Classroom:</span> <b>{record?.classroom ?? session?.classroom?.name}</b></p><p className="mt-3"><span className="text-[#77798b]">Status:</span> <b className="text-[#269b77]">{record?.status}</b></p></div><a href="/student/attendance" className="mt-6 block rounded-xl border px-4 py-3 text-sm font-bold">View My Attendance</a></section>}{message && <div className="mt-4 flex items-center gap-2 rounded-xl border border-[#f1c9cf] bg-[#fff5f6] px-4 py-3 text-sm text-[#a33b4d]" role="alert"><XCircle size={17}/>{message}</div>}<p className="mt-6 flex items-center justify-center gap-2 text-center text-[11px] text-[#999baa]"><MapPin size={13}/> Attendance is verified against your classroom location.</p></div></main>
}
function StepHeader({ icon, title, text }: { icon: React.ReactNode; title: string; text: string }) { return <div className="mb-6"><div className="flex size-11 items-center justify-center rounded-xl bg-[#f0efff] text-[#5046e5]">{icon}</div><h1 className="mt-4 text-3xl font-bold">{title}</h1><p className="mt-2 text-sm leading-6 text-[#77798b]">{text}</p></div> }

export function StudentAttendanceRoute() { return <StudentAttendance/> }
