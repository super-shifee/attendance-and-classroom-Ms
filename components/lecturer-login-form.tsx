'use client'

import { useId, useState, type FormEvent } from 'react'
import { LoaderCircle, LogIn } from 'lucide-react'

export default function LecturerLoginForm({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const emailId = useId()
  const passwordId = useId()
  const errorId = useId()

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const response = await fetch('/api/auth/lecturer/login', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ email, password }),
      })
      const data = await response.json().catch(() => ({}))
      if (!response.ok) throw new Error(data.error || 'Sign-in failed. Try again.')
      setPassword('')
      onSignedIn()
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Sign-in failed. Try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section aria-labelledby={`${emailId}-title`} className="mx-auto max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
    <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Lecturer sign-in</p>
    <h2 id={`${emailId}-title`} className="mt-2 text-2xl font-bold">Sign in to send announcements</h2>
    <p className="mt-1 text-sm text-[#858698]">Use the email and password your administrator set for your lecturer account.</p>
    <form onSubmit={submit} className="mt-6 space-y-4">
      <label htmlFor={emailId} className="block text-xs font-bold text-[#45495c]">Email
        <input id={emailId} type="email" value={email} onChange={(event) => setEmail(event.target.value)} required autoComplete="username" aria-describedby={error ? errorId : undefined} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 text-sm font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" />
      </label>
      <label htmlFor={passwordId} className="block text-xs font-bold text-[#45495c]">Password
        <input id={passwordId} type="password" value={password} onChange={(event) => setPassword(event.target.value)} required autoComplete="current-password" aria-describedby={error ? errorId : undefined} className="mt-2 h-11 w-full rounded-xl border border-[#e0e1ea] px-3 text-sm font-normal outline-none focus:border-[#5046e5] focus:ring-2 focus:ring-[#5046e5]/15" />
      </label>
      {error && <p id={errorId} role="alert" className="text-sm text-[#a33b3b]">{error}</p>}
      <button type="submit" disabled={busy} className="flex min-h-11 w-full items-center justify-center gap-2 rounded-xl bg-[#5046e5] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4339d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5046e5] focus-visible:ring-offset-2 disabled:opacity-60">
        {busy ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <LogIn size={16} aria-hidden="true" />} Sign in
      </button>
    </form>
  </section>
}
