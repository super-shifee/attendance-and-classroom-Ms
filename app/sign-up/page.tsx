'use client'

import { FormEvent, useEffect, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signUp } from '@/lib/auth-client'

type Role = 'STUDENT' | 'LECTURER' | 'ADMIN'

const credentials: Record<Role, { email: string; password: string; label: string }> = {
  STUDENT: { email: 'student@ambou.edu', password: 'S12345', label: 'Student' },
  LECTURER: { email: 'lecturer@ambou.edu', password: 'L12345', label: 'Lecturer' },
  ADMIN: { email: 'admin@ambou.edu', password: 'A12345', label: 'Admin' },
}

export default function SignUpPage() {
  const router = useRouter()
  const [role, setRole] = useState<Role>('STUDENT')
  const [email, setEmail] = useState(credentials.STUDENT.email)
  const [password, setPassword] = useState(credentials.STUDENT.password)
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    setEmail(credentials[role].email)
    setPassword(credentials[role].password)
    setMessage('')
    setError('')
  }, [role])

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setMessage('')
    setError('')
    try {
      const result = await signUp.email({ name: credentials[role].label, email, password })
      if (result.error) throw new Error(result.error.message || 'This account may already be registered.')
      const profileResponse = await fetch('/api/auth/register-profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ role, email }) })
      const profile = await profileResponse.json()
      if (!profileResponse.ok) throw new Error(profile.error || 'Account registration failed.')
      router.replace(role === 'STUDENT' ? '/student' : role === 'ADMIN' ? '/admin' : '/lecturer/overview')
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account registration failed.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">Create development account</h1><p className="mt-2 text-sm text-[#858698]">Choose a role. The development credentials are prefilled and editable.</p><fieldset className="mt-6"><legend className="text-xs font-bold">Choose your role</legend><div className="mt-2 grid grid-cols-3 gap-2">{(['STUDENT', 'LECTURER', 'ADMIN'] as Role[]).map((option) => <button key={option} type="button" onClick={() => setRole(option)} className={`rounded-xl border px-3 py-3 text-sm font-bold ${role === option ? 'border-[#5046e5] bg-[#f0efff] text-[#5046e5]' : 'border-[#e8e9f1] text-[#626477]'}`}>{credentials[option].label}</button>)}</div></fieldset><label className="mt-5 block text-xs font-bold">Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label><label className="mt-4 block text-xs font-bold">Password<input required minLength={6} type="text" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>{message && <p role="status" className="mt-4 text-sm text-emerald-700">{message}</p>}{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error} <button type="button" onClick={() => router.push('/sign-in')} className="font-bold underline">Sign in</button></p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Registering…' : 'Register account'}</button><button type="button" onClick={() => router.push('/sign-in')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Already registered? Sign in</button></form></main>
}
