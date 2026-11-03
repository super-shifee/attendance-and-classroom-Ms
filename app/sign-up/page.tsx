'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signUp } from '@/lib/auth-client'
import { authEmail } from '@/lib/auth-identifiers'

export default function SignUpPage() {
  const router = useRouter()
  const [ugr, setUgr] = useState('')
  const [password, setPassword] = useState('')
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setError('')
    if (password !== confirmPassword) { setError('Passwords do not match.'); return }
    setBusy(true)
    try {
      const normalizedUgr = ugr.trim().toUpperCase()
      const result = await signUp.email({ name: normalizedUgr, email: authEmail('STUDENT', normalizedUgr), password })
      if (result.error) throw new Error('That UGR may already be registered. Try signing in.')
      const profileResponse = await fetch('/api/auth/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role: 'STUDENT', ugr: normalizedUgr }) })
      const profile = await profileResponse.json()
      if (!profileResponse.ok) throw new Error(profile.error || 'The student account could not be created.')
      router.replace('/student')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Registration failed. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Create student account</h1><p className="mt-2 text-sm text-[#858698]">Register with your university registration number and password.</p><label className="mt-6 block text-xs font-bold">Enter your UGR<input required value={ugr} onChange={(event) => setUgr(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder="UGR/21/0412" /></label><label className="mt-4 block text-xs font-bold">Password<input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label><label className="mt-4 block text-xs font-bold">Confirm password<input required minLength={8} type="password" value={confirmPassword} onChange={(event) => setConfirmPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Creating account…' : 'Create account'}</button><button type="button" onClick={() => router.push('/sign-in')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Back to sign in</button></form></main>
}
