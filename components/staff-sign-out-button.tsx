'use client'

import { useRouter } from 'next/navigation'
import { useState } from 'react'

export default function StaffSignOutButton() {
  const router = useRouter()
  const [busy, setBusy] = useState(false)

  async function signOut() {
    setBusy(true)
    try {
      await fetch('/api/auth/logout', { method: 'POST' })
    } finally {
      router.replace('/sign-in')
      router.refresh()
    }
  }

  return <button type="button" onClick={signOut} disabled={busy} className="rounded-lg border border-[#e0e1ea] bg-white px-3 py-2 text-xs font-semibold text-[#5d6172] hover:bg-slate-50 disabled:opacity-60">{busy ? 'Signing out…' : 'Sign out'}</button>
}
