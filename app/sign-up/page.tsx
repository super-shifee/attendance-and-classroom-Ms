'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signUp } from '@/lib/auth-client'

export default function SignUpPage() {
  const router = useRouter()
  const [role, setRole] = useState<'LECTURER' | 'STUDENT' | 'ADMIN'>('STUDENT')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault(); setBusy(true); setError('')
    try {
      const eligibility = await fetch('/api/auth/eligibility', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(role === 'STUDENT' ? { role, ugr: identifier } : { role, email: identifier }) }).then((response) => response.json())
      if (!eligibility.email) throw new Error(eligibility.error || 'The university record could not be verified.')
      const result = await signUp.email({ name: eligibility.name, email: eligibility.email, password })
      if (result.error) throw new Error(result.error.message || 'This account may already be set up. Try signing in.')
      router.replace(role === 'STUDENT' ? '/student' : role === 'ADMIN' ? '/admin' : '/lecturer/overview'); router.refresh()
    } catch (reason) { setError(reason instanceof Error ? reason.message : 'Account setup failed.') } finally { setBusy(false) }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Set up your existing account</h1><p className="mt-2 text-sm text-[#858698]">Verify the university record first, then create a secure password.</p><label className="mt-6 block text-xs font-bold">Account type<select value={role} onChange={(event) => { setRole(event.target.value as typeof role); setIdentifier('') }} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm"><option value="STUDENT">Student</option><option value="LECTURER">Lecturer</option><option value="ADMIN">Administrator</option></select></label><label className="mt-4 block text-xs font-bold">{role === 'STUDENT' ? 'University registration number (UGR)' : 'Registered university email'}<input required type={role === 'STUDENT' ? 'text' : 'email'} value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder={role === 'STUDENT' ? 'UGR/21/0412' : 'lecturer@university.edu'} /></label><label className="mt-4 block text-xs font-bold">Password<input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder="At least 8 characters" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Setting up account…' : 'Set up account'}</button><button type="button" onClick={() => router.push('/sign-in')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Back to sign in</button></form></main>
}
