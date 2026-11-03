'use client'

import { FormEvent, useState } from 'react'
import { useRouter } from 'next/navigation'
import { signIn, signUp } from '@/lib/auth-client'

type Role = 'STUDENT' | 'LECTURER'
type Mode = 'create' | 'existing'

export default function SignUpPage() {
  const router = useRouter()
  const [mode, setMode] = useState<Mode>('create')
  const [role, setRole] = useState<Role>('STUDENT')
  const [fullName, setFullName] = useState('')
  const [email, setEmail] = useState('')
  const [identifier, setIdentifier] = useState('')
  const [campus, setCampus] = useState('AU Woliso Campus')
  const [department, setDepartment] = useState('Computer Science')
  const [password, setPassword] = useState('')
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  function changeMode(nextMode: Mode) {
    setMode(nextMode)
    setError('')
    setIdentifier('')
    setFullName('')
    setEmail('')
  }

  async function submit(event: FormEvent) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      if (mode === 'existing') {
        const response = await fetch('/api/auth/eligibility', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(role === 'STUDENT' ? { role, ugr: identifier } : { role, email: identifier.trim() }) })
        const eligibility = await response.json()
        if (!response.ok || !eligibility.email) throw new Error(eligibility.error || 'The university record could not be verified.')
        const result = await signUp.email({ name: eligibility.name, email: eligibility.email, password })
        if (result.error) throw new Error('This account may already be set up. Try signing in.')
        router.replace(role === 'STUDENT' ? '/student' : '/lecturer/overview')
      } else {
        if (!email.trim()) throw new Error('Enter an email address.')
        const result = await signUp.email({ name: fullName.trim(), email: email.trim(), password })
        if (result.error) throw new Error('This email is already registered. Try signing in.')
        const profileResponse = await fetch('/api/auth/profile', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(role === 'STUDENT' ? { role, fullName, ugr: identifier, campus, department } : { role, fullName, staffId: identifier, campus }) })
        const profile = await profileResponse.json()
        if (!profileResponse.ok) throw new Error(profile.error || 'Your account could not be saved.')
        router.replace(role === 'STUDENT' ? '/student' : '/lecturer/overview')
      }
      router.refresh()
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Account creation failed.')
    } finally {
      setBusy(false)
    }
  }

  const existing = mode === 'existing'
  return <main className="flex min-h-screen items-center justify-center bg-[#f7f8fc] p-6"><form onSubmit={submit} className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 shadow-sm"><p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p><h1 className="mt-2 text-2xl font-bold">{existing ? 'Set up your existing account' : 'Create your account'}</h1><p className="mt-2 text-sm text-[#858698]">{existing ? 'Use your university record, then create a secure password.' : 'Create a secure account for your university role.'}</p><div className="mt-5 grid grid-cols-2 gap-2 rounded-xl bg-[#f4f4fb] p-1"><button type="button" onClick={() => changeMode('create')} className={`rounded-lg px-3 py-2 text-xs font-bold ${!existing ? 'bg-white text-[#5046e5] shadow-sm' : 'text-[#858698]'}`}>New account</button><button type="button" onClick={() => changeMode('existing')} className={`rounded-lg px-3 py-2 text-xs font-bold ${existing ? 'bg-white text-[#5046e5] shadow-sm' : 'text-[#858698]'}`}>Existing record</button></div><label className="mt-5 block text-xs font-bold">Account type<select value={role} onChange={(event) => { setRole(event.target.value as Role); setIdentifier('') }} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm"><option value="STUDENT">Student</option><option value="LECTURER">Lecturer</option></select></label>{!existing && <label className="mt-4 block text-xs font-bold">Full name<input required value={fullName} onChange={(event) => setFullName(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>}{!existing && <label className="mt-4 block text-xs font-bold">Email<input required type="email" value={email} onChange={(event) => setEmail(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>}<label className="mt-4 block text-xs font-bold">{existing ? role === 'STUDENT' ? 'University registration number (UGR)' : 'Registered university email' : role === 'STUDENT' ? 'University registration number (UGR)' : 'Staff ID'}<input required type={existing && role === 'LECTURER' ? 'email' : 'text'} value={identifier} onChange={(event) => setIdentifier(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder={role === 'STUDENT' ? 'UGR/21/0412' : existing ? 'lecturer@university.edu' : 'STAFF-001'} /></label>{!existing && <label className="mt-4 block text-xs font-bold">Campus<input required value={campus} onChange={(event) => setCampus(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>}{!existing && role === 'STUDENT' && <label className="mt-4 block text-xs font-bold">Department<input required value={department} onChange={(event) => setDepartment(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" /></label>}<label className="mt-4 block text-xs font-bold">Password<input required minLength={8} type="password" value={password} onChange={(event) => setPassword(event.target.value)} className="mt-2 w-full rounded-xl border px-3 py-3 text-sm" placeholder="At least 8 characters" /></label>{error && <p role="alert" className="mt-4 text-sm text-[#a33b3b]">{error}</p>}<button disabled={busy} className="mt-6 w-full rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white disabled:opacity-50">{busy ? 'Saving account…' : existing ? 'Set up account' : 'Create account'}</button><button type="button" onClick={() => router.push('/sign-in')} className="mt-3 w-full text-sm font-bold text-[#5046e5]">Back to sign in</button></form></main>
}
