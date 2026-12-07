'use client'

import { useId, useState, type FormEvent } from 'react'
import { LoaderCircle, ShieldCheck } from 'lucide-react'

export type VerifiedStudentIdentity = { studentId: string; fullName: string; ugr: string }

export default function StudentIdentityForm({ onVerified }: { onVerified: (identity: VerifiedStudentIdentity) => void }) {
  const [ugr, setUgr] = useState('')
  const [fullName, setFullName] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const ugrId = useId()
  const nameId = useId()
  const errorId = useId()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/notifications/student/verify', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ ugr, fullName }),
      })
      const data = await response.json()
      if (!response.ok) throw new Error(data.error || 'Your identity could not be verified.')
      onVerified({ studentId: data.student._id, fullName: data.student.fullName, ugr: data.student.ugr })
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Your identity could not be verified.')
    } finally {
      setBusy(false)
    }
  }

  return <section aria-labelledby={`${ugrId}-title`} className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
    <h2 id={`${ugrId}-title`} className="flex items-center gap-2 text-lg font-bold"><ShieldCheck size={18} className="text-[#5046e5]" aria-hidden="true" /> Verify your identity</h2>
    <p className="mt-1 text-sm text-[#858698]">Enter your full name and registration number exactly as registered. Your notifications are linked only to the registration number you verify.</p>
    <form onSubmit={submit} className="mt-5 grid gap-4 sm:grid-cols-2">
      <label htmlFor={ugrId} className="text-xs font-bold text-[#45495c]">Registration number (UGR)
        <input id={ugrId} value={ugr} onChange={(event) => setUgr(event.target.value)} required maxLength={40} autoComplete="off" aria-describedby={error ? errorId : undefined} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 text-sm font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" placeholder="e.g. UGR/1234/15" />
      </label>
      <label htmlFor={nameId} className="text-xs font-bold text-[#45495c]">Full name
        <input id={nameId} value={fullName} onChange={(event) => setFullName(event.target.value)} required maxLength={120} autoComplete="name" aria-describedby={error ? errorId : undefined} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 text-sm font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" />
      </label>
      {error && <p id={errorId} role="alert" className="text-sm text-[#a33b3b] sm:col-span-2">{error}</p>}
      <div className="sm:col-span-2">
        <button type="submit" disabled={busy} className="flex min-h-11 items-center gap-2 rounded-xl bg-[#5046e5] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4339d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5046e5] focus-visible:ring-offset-2 disabled:opacity-60">
          {busy && <LoaderCircle size={16} className="animate-spin" aria-hidden="true" />} Verify
        </button>
      </div>
    </form>
  </section>
}
