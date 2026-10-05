'use client'

import { useEffect, useRef, useState } from 'react'
import { useSearchParams } from 'next/navigation'
import QrScanner from 'qr-scanner'
import { Camera, CheckCircle2, MapPin, QrCode, ShieldCheck, UserRound, XCircle } from 'lucide-react'

type Step = 'scan' | 'identity' | 'confirm' | 'face' | 'success'
type Session = { sessionId: string; course?: { name?: string; code?: string }; classroom?: { name?: string; campus?: string }; expiresAt?: string }
type RecordData = { studentFullName: string; ugr: string; course: string; classroom: string; checkInTime: string; status: string }

export default function StudentAttendance() {
  const searchParams = useSearchParams()
  const deepLinkToken = searchParams.get('token') || ''
  const [step, setStep] = useState<Step>('scan')
  const [token, setToken] = useState(deepLinkToken)
  const [session, setSession] = useState<Session | null>(null)
  const [studentId, setStudentId] = useState('')
  const [ugr, setUgr] = useState('')
  const [student, setStudent] = useState<any>(null)
  const [record, setRecord] = useState<RecordData | null>(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [cameraReady, setCameraReady] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)

  useEffect(() => () => streamRef.current?.getTracks().forEach((track) => track.stop()), [])

  async function validateQr() {
    setError(''); setBusy(true)
    try { const response = await fetch('/api/attendance/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Invalid QR Code'); setSession(data); setStep('identity') } catch (e) { setError(e instanceof Error ? e.message : 'Invalid QR Code') } finally { setBusy(false) }
  }

  useEffect(() => {
    if (!deepLinkToken || step !== 'scan') return
    validateQr()
  }, [deepLinkToken])

  async function verifyUgr() {
    setError(''); setBusy(true)
    try { const response = await fetch('/api/attendance/verify-ugr', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId, ugr, sessionId: session?.sessionId }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Invalid UGR Number'); setStudent(data.student); setStep('confirm') } catch (e) { setError(e instanceof Error ? e.message : 'Unable to verify UGR') } finally { setBusy(false) }
  }

  async function startFace() { setError(''); setStep('face'); try { const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: 'user' }, audio: false }); streamRef.current = stream; if (videoRef.current) { videoRef.current.srcObject = stream; await videoRef.current.play() }; setCameraReady(true) } catch { setError('Camera permission is required for face verification.') } }

  async function verifyFaceAndRecord() {
    setError(''); setBusy(true)
    try { const faceResponse = await fetch('/api/attendance/verify-face', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ studentId, sessionId: session?.sessionId }) }); const face = await faceResponse.json(); if (!faceResponse.ok || face.status !== 'VERIFIED') throw new Error(face.error || 'Face verification failed. Please try again.'); const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 })); const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ token, studentId, latitude: position.coords.latitude, longitude: position.coords.longitude, faceVerificationStatus: 'VERIFIED', deviceInfo: navigator.userAgent }) }); const data = await response.json(); if (!response.ok) throw new Error(data.error || 'Unable to record attendance'); setRecord(data.record); setStep('success'); streamRef.current?.getTracks().forEach((track) => track.stop()) } catch (e) { setError(e instanceof Error ? e.message : 'Unable to record attendance') } finally { setBusy(false) }
  }

  return <main className="min-h-screen bg-[#f7f8fc] px-4 py-8 text-[#171a2b] sm:px-6"><div className="mx-auto max-w-xl"><header className="mb-8 flex items-center gap-3"><div className="flex size-11 items-center justify-center rounded-2xl bg-[#5046e5] text-white"><ShieldCheck size={22}/></div><div><b className="text-lg">Attendly</b><p className="text-[10px] uppercase tracking-[.18em] text-[#999baa]">Student attendance</p></div></header><div className="rounded-3xl border border-[#e8e9f1] bg-white p-5 shadow-sm sm:p-8">{step === 'scan' && <ScanStep token={token} setToken={setToken} onSubmit={validateQr} busy={busy}/>} {step === 'identity' && <IdentityStep studentId={studentId} setStudentId={setStudentId} ugr={ugr} setUgr={setUgr} onSubmit={verifyUgr} busy={busy} session={session}/>} {step === 'confirm' && <ConfirmStep student={student} session={session} onContinue={startFace}/>} {step === 'face' && <FaceStep videoRef={videoRef} cameraReady={cameraReady} onVerify={verifyFaceAndRecord} busy={busy}/>} {step === 'success' && <SuccessStep record={record}/>} {error && <div role="alert" className="mt-5 flex items-start gap-2 rounded-xl bg-red-50 p-3 text-sm text-red-700"><XCircle size={18} className="mt-0.5 shrink-0"/>{error}</div>}</div></div></main>
}

function ScanStep({ token, setToken, onSubmit, busy }: any) { const videoRef = useRef<HTMLVideoElement>(null); const submitted = useRef(false); useEffect(() => { if (!videoRef.current) return; const scanner = new QrScanner(videoRef.current, (result) => { if (submitted.current) return; submitted.current = true; setToken(result.data); onSubmit(result.data) }, { highlightScanRegion: true, highlightCodeOutline: true }); scanner.start().catch(() => undefined); return () => { scanner.stop(); scanner.destroy() } }, [setToken, onSubmit]); return <><div className="mb-7 text-center"><div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-[#f0efff] text-[#5046e5]"><QrCode size={30}/></div><h1 className="text-2xl font-bold">Scan Attendance QR Code</h1><p className="mt-2 text-sm text-[#858698]">Please scan the QR code displayed by your teacher to continue.</p></div><div className="relative aspect-video overflow-hidden rounded-2xl border-2 border-dashed border-[#c9c7fc] bg-[#171a2b]"><video ref={videoRef} className="size-full object-cover" playsInline muted/><div className="pointer-events-none absolute inset-[18%] rounded-2xl border-2 border-white/80"/><div className="absolute inset-x-0 bottom-3 text-center text-xs text-white">Point your camera at the QR code</div></div><label className="mt-6 block text-xs font-bold">QR token<input value={token} onChange={(e) => setToken(e.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm outline-none focus:border-[#5046e5]" placeholder="Paste a live QR token" /></label><button disabled={busy || !token} onClick={onSubmit} className="mt-4 w-full rounded-xl bg-[#5046e5] py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Validating QR Code...' : 'Validate QR code'}</button></> }
function IdentityStep({ studentId, setStudentId, ugr, setUgr, onSubmit, busy, session }: any) { return <><StepHeader title="Verify your identity" subtitle="Confirm the student account and UGR assigned to you."/><InfoPill session={session}/><label className="mt-6 block text-xs font-bold">Student account ID<input value={studentId} onChange={(e) => setStudentId(e.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm" placeholder="Your student ID" /></label><label className="mt-4 block text-xs font-bold">UGR number<input value={ugr} onChange={(e) => setUgr(e.target.value)} className="mt-2 w-full rounded-xl border px-4 py-3 text-sm uppercase" placeholder="UGR123456" /></label><button disabled={busy || !studentId || !ugr} onClick={onSubmit} className="mt-6 w-full rounded-xl bg-[#5046e5] py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Verifying UGR...' : 'Continue'}</button></> }
function ConfirmStep({ student, session, onContinue }: any) { return <><StepHeader title="Confirm your details" subtitle="Check that these details match your enrollment."/><div className="mt-6 space-y-3 rounded-2xl bg-[#f7f8fc] p-4 text-sm">{[['Student', student?.fullName], ['UGR', student?.ugr], ['Department', student?.department || '—'], ['Course', `${session?.course?.code || ''} · ${session?.course?.name || ''}`], ['Classroom', session?.classroom?.name]].map(([label, value]) => <div className="flex justify-between gap-4" key={label}><span className="text-[#858698]">{label}</span><b className="text-right">{value}</b></div>)}</div><button onClick={onContinue} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3.5 text-sm font-bold text-white"><Camera size={17}/> Continue to face verification</button></> }
function FaceStep({ videoRef, cameraReady, onVerify, busy }: any) { return <><StepHeader title="Face verification" subtitle="Position your face inside the frame and look directly at the camera."/><div className="relative mt-6 overflow-hidden rounded-2xl bg-[#171a2b] aspect-[4/3]"><video ref={videoRef} className="size-full object-cover" playsInline muted/><div className="pointer-events-none absolute inset-[14%] rounded-[40%] border-2 border-white/80"/>{!cameraReady && <div className="absolute inset-0 flex items-center justify-center text-sm text-white">Preparing camera...</div>}</div><div className="mt-4 flex items-center gap-2 text-xs text-[#77798b]"><MapPin size={15}/> Camera and location are required to record attendance.</div><button disabled={busy || !cameraReady} onClick={onVerify} className="mt-6 w-full rounded-xl bg-[#5046e5] py-3.5 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Verifying identity...' : 'Verify face and record attendance'}</button></> }
function SuccessStep({ record }: { record: RecordData | null }) { return <div className="py-7 text-center"><div className="mx-auto flex size-20 items-center justify-center rounded-full bg-[#e8f8f2] text-[#269b77]"><CheckCircle2 size={42}/></div><h1 className="mt-5 text-2xl font-bold">Attendance Taken Successfully</h1><p className="mt-2 text-sm text-[#858698]">Your attendance has been recorded successfully.</p><div className="mt-7 space-y-3 rounded-2xl bg-[#f7f8fc] p-5 text-left text-sm">{[['Student', record?.studentFullName], ['UGR', record?.ugr], ['Course', record?.course], ['Classroom', record?.classroom], ['Time', record?.checkInTime ? new Date(record.checkInTime).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }) : '—'], ['Status', record?.status]].map(([label, value]) => <div className="flex justify-between gap-4" key={label}><span className="text-[#858698]">{label}</span><b>{value}</b></div>)}</div></div> }
function StepHeader({ title, subtitle }: { title: string; subtitle: string }) { return <div><h1 className="text-2xl font-bold">{title}</h1><p className="mt-2 text-sm text-[#858698]">{subtitle}</p></div> }
function InfoPill({ session }: { session: Session | null }) { return <div className="mt-5 flex items-center gap-3 rounded-xl border border-[#e8e9f1] p-3 text-sm"><UserRound size={18} className="text-[#5046e5]"/><span><b>{session?.course?.code} · {session?.course?.name}</b><span className="block text-xs text-[#858698]">{session?.classroom?.name}</span></span></div> }
