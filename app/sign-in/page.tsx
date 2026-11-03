'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn } from '@/lib/auth-client'

export default function SignInPage() {
  const router = useRouter()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const result = await signIn.email({ email: email.trim(), password })
      if (result.error) throw new Error('Invalid email or password.')
      const identityResponse = await fetch('/api/auth/me', { cache: 'no-store' })
      const identity = await identityResponse.json()
      if (!identityResponse.ok || !identity.role) throw new Error('This account is not linked to an Attendly university profile. Use account setup or contact an administrator.')
      router.replace(identity.role === 'STUDENT' ? '/student' : identity.role === 'ADMIN' ? '/admin' : '/lecturer/overview')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Unable to sign in. Please try again.')
    } finally {
      setBusy(false)
    }
  }
  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Sign in</h1><p className="mt-2 text-sm text-[#858698]">Use your university account to continue.</p><label className="mt-6 block text-xs font-bold">Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label><label className="mt-4 block text-xs font-bold">Password<input required type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Signing in…' : 'Sign in'}</button><button type="button" onClick={() => router.push('/sign-up')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Set up an existing university account</button></form></main>
}
