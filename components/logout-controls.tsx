'use client'

import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { signOut } from '@/lib/auth-client'

export default function LogoutControls({ compact = false }: { compact?: boolean }) {
  const router = useRouter()
  async function logout() {
    await signOut()
    router.replace('/')
    router.refresh()
  }
  return <div className={compact ? 'flex items-center gap-4' : 'flex flex-col gap-2'}><Link href="/" className="rounded-lg px-3 py-2 text-xs font-bold text-[#77798b] hover:bg-[#f7f8fc] hover:text-[#5046e5]">Home</Link><button type="button" onClick={logout} className="rounded-lg px-3 py-2 text-left text-xs font-bold text-[#a33b3b] hover:bg-[#fff3f3]">Log out</button></div>
}
