'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth-client'

type Role = 'STUDENT' | 'LECTURER' | 'ADMIN'

const labels: Record<Role, string> = { STUDENT: 'Enter your UGR', LECTURER: 'Enter your Lecturer ID', ADMIN: 'Enter your Admin ID' }

export default function SignInPage() {
  const router = useRouter()
  const [role, setRole] = useState<Role>('STUDENT')
  const [identifier, setIdentifier] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const identityResponse = await fetch('/api/auth/identity', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role, identifier }) })
      const identity = await identityResponse.json()
      if (!identityResponse.ok) throw new Error(identity.error || 'Enter your identification number and password.')
      const result = await signIn.email({ email: identity.email, password })
      if (result.error) throw new Error('Invalid identification number or password.')
      const sessionResponse = await fetch('/api/auth/me', { cache: 'no-store' })
      const session = await sessionResponse.json()
      if (!sessionResponse.ok || session.role !== role) throw new Error('Invalid identification number or password.')
      router.replace(role === 'STUDENT' ? '/student' : role === 'ADMIN' ? '/admin' : '/lecturer/overview')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Sign in</h1><p className="mt-2 text-sm text-[#858698]">Use your university identification number.</p><div className="mt-5 grid grid-cols-3 gap-1 rounded-xl bg-[#f4f4fb] p-1">{(['STUDENT', 'LECTURER', 'ADMIN'] as Role[]).map((option) => <button key={option} type="button" onClick={() => { setRole(option); setIdentifier(''); setError('') }} className={`rounded-lg px-2 py-2 text-xs font-bold ${role === option ? 'bg-white text-[#5046e5] shadow-sm' : 'text-[#858698]'}`}>{option[0] + option.slice(1).toLowerCase()}</button>)}</div><label className="mt-5 block text-xs font-bold">{labels[role]}<input required value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label><label className="mt-4 block text-xs font-bold">Password<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button>{role === 'STUDENT' && <button type="button" onClick={() => router.push('/sign-up')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Create a student account</button>}</form></main>
}
