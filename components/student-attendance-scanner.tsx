'use client'

import { useEffect, useRef, useState } from 'react'
import { Camera, CheckCircle2, LoaderCircle, ShieldCheck, UserCheck } from 'lucide-react'

type Validation = { sessionId: string; course?: { code?: string; name?: string }; classroom?: { name?: string; campus?: string }; expiresAt: string }
type StudentIdentity = { name: string; ugr: string }
type BarcodeDetectorLike = { detect: (source: HTMLVideoElement) => Promise<Array<{ rawValue?: string }>> }

declare global { interface Window { BarcodeDetector?: new (options?: { formats?: string[] }) => BarcodeDetectorLike } }

function tokenFromValue(value: string) {
  try { return new URL(value).searchParams.get('token') ?? value } catch { return value.trim() }
}

export function StudentAttendanceScanner({ initialToken = '' }: { initialToken?: string }) {
  const [token, setToken] = useState(tokenFromValue(initialToken))
  const [validation, setValidation] = useState<Validation | null>(null)
  const [identity, setIdentity] = useState<StudentIdentity | null>(null)
  const [ugr, setUgr] = useState('')
  const [message, setMessage] = useState('')
  const [status, setStatus] = useState<'scan' | 'verify' | 'success'>('scan')
  const [busy, setBusy] = useState(false)
  const [cameraOn, setCameraOn] = useState(false)
  const videoRef = useRef<HTMLVideoElement>(null)
  const streamRef = useRef<MediaStream | null>(null)
  const scanTimer = useRef<number | null>(null)

  const stopCamera = () => { if (scanTimer.current) window.clearTimeout(scanTimer.current); streamRef.current?.getTracks().forEach(track => track.stop()); streamRef.current = null; setCameraOn(false) }
  useEffect(() => () => stopCamera(), [])

  const validate = async (raw = token) => {
    const nextToken = tokenFromValue(raw)
    if (!nextToken) return setMessage('Scan a QR code to continue.')
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/attendance/validate', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token: nextToken }) })
      const data = await response.json()
      if (!response.ok) { setMessage(data.error ?? 'Invalid QR Code'); return }
      setToken(nextToken); setValidation(data); setStatus('verify'); stopCamera()
    } catch { setMessage('Unable to validate QR code. Please try again.') } finally { setBusy(false) }
  }

  const startScanner = async () => {
    setMessage('')
    if (!window.BarcodeDetector) return setMessage('QR scanning is not supported by this browser. Paste the QR link below instead.')
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: { ideal: 'environment' } }, audio: false })
      streamRef.current = stream; if (!videoRef.current) return
      videoRef.current.srcObject = stream; await videoRef.current.play(); setCameraOn(true)
      const detector = new window.BarcodeDetector({ formats: ['qr_code'] })
      const scan = async () => { if (!videoRef.current || !streamRef.current) return; try { const codes = await detector.detect(videoRef.current); const value = codes[0]?.rawValue; if (value) return void await validate(value) } catch { /* continue scanning */ }; scanTimer.current = window.setTimeout(scan, 250) }
      scan()
    } catch { setMessage('Camera access is required to scan the classroom QR code.') }
  }

  const verifyIdentity = async () => {
    if (!ugr.trim()) return setMessage('Enter your UGR number.')
    setBusy(true); setMessage('')
    try {
      const response = await fetch('/api/attendance/verify-identity', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, ugr }) })
      const data = await response.json()
      if (!response.ok) return setMessage(data.error ?? 'Unable to verify identity')
      setIdentity(data.student); setUgr(data.student.ugr)
    } catch { setMessage('Unable to verify your identity. Please try again.') } finally { setBusy(false) }
  }

  const submit = async () => {
    if (!identity) return setMessage('Verify your UGR number before continuing.')
    setBusy(true); setMessage('')
    try {
      const position = await new Promise<GeolocationPosition>((resolve, reject) => navigator.geolocation.getCurrentPosition(resolve, reject, { enableHighAccuracy: true, timeout: 8000 }))
      const response = await fetch('/api/attendance/submit', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, studentId: identity.ugr, latitude: position.coords.latitude, longitude: position.coords.longitude, faceVerificationStatus: 'NOT_VERIFIED', deviceInfo: navigator.userAgent }) })
      const data = await response.json()
      if (!response.ok) return setMessage(data.error ?? 'Unable to record attendance')
      setStatus('success')
    } catch { setMessage('Location access is required inside the classroom.') } finally { setBusy(false) }
  }

  if (status === 'success') return <main className="min-h-screen bg-[#f7f8fc] px-5 py-10 text-[#171a2b]"><div className="mx-auto max-w-lg rounded-3xl border border-[#e8e9f1] bg-white p-10"><div className="py-16 text-center"><CheckCircle2 className="mx-auto size-16 text-emerald-600" /><h1 className="mt-5 text-2xl font-bold">Attendance recorded</h1><p className="mt-2 text-sm text-[#858698]">Your check-in has been saved successfully.</p></div></div></main>

  return <main className="min-h-screen bg-[#f7f8fc] px-5 py-10 text-[#171a2b]"><div className="mx-auto max-w-lg rounded-3xl border border-[#e8e9f1] bg-white p-6 sm:p-10"><div className="flex items-center gap-3"><div className="flex size-10 items-center justify-center rounded-xl bg-[#5046e5] text-white"><UserCheck className="size-5" /></div><div><b>Attendly</b><p className="text-[10px] uppercase tracking-[.18em] text-[#999baa]">Student attendance</p></div></div>{status === 'scan' ? <><h1 className="mt-10 text-2xl font-bold">Scan classroom QR code</h1><p className="mt-2 text-sm text-[#858698]">Allow camera access and point it at the lecturer&apos;s QR code.</p><div className="mt-8 overflow-hidden rounded-2xl bg-[#171a2b]">{cameraOn ? <video ref={videoRef} muted playsInline className="aspect-square w-full object-cover" aria-label="QR code camera scanner" /> : <div className="flex aspect-square flex-col items-center justify-center gap-4 p-8 text-center text-white"><Camera className="size-12 text-indigo-300" /><p className="text-sm text-white/75">Camera preview will appear here</p></div>}</div><button onClick={cameraOn ? stopCamera : startScanner} className="mt-4 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3 text-sm font-bold text-white">{cameraOn ? 'Stop camera' : 'Open camera scanner'}</button><div className="mt-6 border-t border-[#eeeef4] pt-6"><label htmlFor="qr-token" className="text-sm font-semibold">Or paste QR link/token</label><input id="qr-token" value={token} onChange={event => setToken(event.target.value)} placeholder="Paste QR link or token" className="mt-2 w-full rounded-xl border border-[#dedfea] px-4 py-3 text-sm" /><button onClick={() => validate()} disabled={busy} className="mt-3 w-full rounded-xl border border-[#5046e5] py-3 text-sm font-bold text-[#5046e5]">{busy ? <LoaderCircle className="mx-auto size-5 animate-spin" /> : 'Validate QR code'}</button></div></> : <><h1 className="mt-10 text-2xl font-bold">Verify Your Identity</h1><p className="mt-2 text-sm text-[#858698]">Enter your UGR number to confirm you are enrolled in this class.</p>{validation && <div className="mt-6 rounded-2xl bg-[#f5f5ff] p-4 text-sm"><p className="font-semibold">{validation.course?.code} · {validation.course?.name}</p><p className="mt-1 text-[#858698]">{validation.classroom?.name} · {validation.classroom?.campus}</p></div>}<label htmlFor="ugr" className="mt-8 block text-sm font-semibold">UGR Number</label><input id="ugr" value={ugr} onChange={event => { setUgr(event.target.value.toUpperCase()); setIdentity(null) }} placeholder="UGR123456" className="mt-2 w-full rounded-xl border border-[#dedfea] px-4 py-3 text-sm uppercase" disabled={Boolean(identity)} />{identity && <p className="mt-3 flex items-center gap-2 text-sm text-emerald-700"><ShieldCheck className="size-4" />Verified for {identity.name}</p>}{message && <p className="mt-4 rounded-xl bg-red-50 px-4 py-3 text-sm text-red-700" role="alert">{message}</p>}{!identity ? <button onClick={verifyIdentity} disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3 text-sm font-bold text-white">{busy ? <LoaderCircle className="size-5 animate-spin" /> : 'Continue'}</button> : <button onClick={submit} disabled={busy} className="mt-6 flex w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] py-3 text-sm font-bold text-white">{busy ? <LoaderCircle className="size-5 animate-spin" /> : 'Record attendance'}</button>}</>}</div></main>
}

export default StudentAttendanceScanner

void 0
