'use client'

import type { ReactNode } from 'react'
import useSWR from 'swr'
import LecturerLoginForm from '@/components/lecturer-login-form'
import { endLecturerSession, LECTURER_SESSION_KEY, lecturerSessionFetcher, type LecturerSession } from '@/lib/lecturer-session-client'

export default function LecturerAccessGate({ children }: { children: ReactNode }) {
  const { data: session, error, isLoading, mutate } = useSWR<LecturerSession | null>(LECTURER_SESSION_KEY, lecturerSessionFetcher)

  async function signOut() {
    await endLecturerSession()
    await mutate(null, { revalidate: false })
  }

  if (isLoading) return <p role="status" className="text-sm text-[#858698]">Checking lecturer sign-in…</p>
  if (error) return <p role="alert" className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-700">{error.message}</p>
  if (!session) return <LecturerLoginForm onSignedIn={() => void mutate()} />

  return <div className="space-y-4">
    <div className="flex flex-wrap items-center justify-between gap-3 text-xs text-[#858698]">
      <span>Signed in as <b className="font-semibold text-[#45495c]">{session.lecturer.fullName}</b> · {session.lecturer.staffId}</span>
      <button type="button" onClick={signOut} className="font-bold text-[#5046e5]">Sign out</button>
    </div>
    {children}
  </div>
}
