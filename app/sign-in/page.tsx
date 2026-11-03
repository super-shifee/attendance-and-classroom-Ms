'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth-client'

type Role = 'STUDENT' | 'LECTURER' | 'ADMIN'

export default function SignInPage() {
  const router = useRouter()
  const [role, setRole] = useState<Role>('STUDENT')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const label = role === 'STUDENT' ? 'University registration number (UGR)' : role === 'ADMIN' ? 'Administrator email' : 'University email'

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const eligibility = await fetch('/api/auth/eligibility', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(role === 'STUDENT' ? { role, ugr: identifier } : { role, email: identifier }) }).then(async (response) => { const data = await response.json(); if (!response.ok) throw new Error(data.error); return data })
      const result = await signIn.email({ email: eligibility.email, password })
      if (result.error) throw new Error('Incorrect password, or account setup has not been completed.')
      const identityResponse = await fetch('/api/auth/me'); const identity = await identityResponse.json()
      if (!identityResponse.ok || identity.role !== role) throw new Error('This account is not linked to the selected role.')
      router.replace(role === 'STUDENT' ? '/student' : role === 'ADMIN' ? '/admin' : '/lecturer/overview'); router.refresh()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Sign-in failed.') } finally { setBusy(false) }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Sign in</h1><p className="mt-2 text-sm text-[#858698]">Choose your university role and use its registered identifier.</p><label className="mt-6 block text-xs font-bold">Account type<select value={role} onChange={(event) => { setRole(event.target.value as Role); setIdentifier(''); setError('') }} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm"><option value="STUDENT">Student</option><option value="LECTURER">Lecturer</option><option value="ADMIN">Administrator</option></select></label><label className="mt-4 block text-xs font-bold">{label}<input required type={role === 'STUDENT' ? 'text' : 'email'} value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder={role === 'STUDENT' ? 'UGR/77230/17' : 'name@university.edu'} /></label><label className="mt-4 block text-xs font-bold">Password<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" onClick={() => router.push('/sign-up')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Set up an existing university account</button></form></main>
}
