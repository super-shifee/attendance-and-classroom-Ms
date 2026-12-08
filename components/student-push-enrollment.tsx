'use client'

import { useState } from 'react'
import { Bell, BellOff, LoaderCircle } from 'lucide-react'
import type { VerifiedStudentIdentity } from '@/components/student-identity-form'
import { ONESIGNAL_SITE_ORIGIN, runWithOneSignal } from '@/lib/onesignal-client'

type Message = { tone: 'success' | 'error'; text: string }

const SUBSCRIPTION_POLL_ATTEMPTS = 20
const SUBSCRIPTION_POLL_INTERVAL_MS = 500

const jsonHeaders = { 'content-type': 'application/json' }

async function readError(response: Response, fallback: string) {
  const data = await response.json().catch(() => ({}))
  return data.error || fallback
}

export default function StudentPushEnrollment({ identity }: { identity: VerifiedStudentIdentity }) {
  const [busy, setBusy] = useState<'enable' | 'disable' | null>(null)
  const [message, setMessage] = useState<Message | null>(null)

  async function enable() {
    setBusy('enable')
    setMessage(null)
    try {
      if (window.location.origin !== ONESIGNAL_SITE_ORIGIN) throw new Error('Push notifications can only be enabled on the deployed Attendly site.')
      if (!('Notification' in window)) throw new Error('This browser does not support web push notifications.')
      if (Notification.permission === 'denied') throw new Error('Notifications are blocked for this site. Allow them in your browser settings, then try again.')

      const verification = await fetch('/api/notifications/student/verify', {
        method: 'POST',
        headers: jsonHeaders,
        body: JSON.stringify({ ugr: identity.ugr, fullName: identity.fullName }),
      })
      if (!verification.ok) throw new Error(await readError(verification, 'Your identity could not be verified.'))
      const { student, identityToken } = await verification.json()

      const subscriptionId = await runWithOneSignal(async (OneSignal) => {
        await OneSignal.login(student.ugr, identityToken ?? undefined)
        await OneSignal.Notifications.requestPermission()
        for (let attempt = 0; attempt < SUBSCRIPTION_POLL_ATTEMPTS; attempt += 1) {
          const subscription = OneSignal.User.PushSubscription
          if (subscription.optedIn && subscription.id) return subscription.id
          await new Promise((resolve) => setTimeout(resolve, SUBSCRIPTION_POLL_INTERVAL_MS))
        }
        return null
      })
      if (!subscriptionId) throw new Error('Notification permission was not granted, so this device could not be linked.')

      const link = await fetch('/api/notifications/subscriptions', {
        method: 'PUT',
        headers: jsonHeaders,
        body: JSON.stringify({ ugr: identity.ugr, fullName: identity.fullName, subscriptionId }),
      })
      if (!link.ok) throw new Error(await readError(link, 'Push notifications could not be linked to this student.'))
      setMessage({ tone: 'success', text: `Notifications are enabled for ${student.ugr} on this device.` })
    } catch (cause) {
      setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'Push notifications could not be enabled.' })
    } finally {
      setBusy(null)
    }
  }

  async function disable() {
    setBusy('disable')
    setMessage(null)
    try {
      const unlink = await fetch('/api/notifications/subscriptions', {
        method: 'DELETE',
        headers: jsonHeaders,
        body: JSON.stringify({ ugr: identity.ugr, fullName: identity.fullName }),
      })
      if (!unlink.ok) throw new Error(await readError(unlink, 'Push notifications could not be turned off.'))
      await runWithOneSignal((OneSignal) => OneSignal.logout())
      setMessage({ tone: 'success', text: 'Notifications are turned off for this device.' })
    } catch (cause) {
      setMessage({ tone: 'error', text: cause instanceof Error ? cause.message : 'Push notifications could not be turned off.' })
    } finally {
      setBusy(null)
    }
  }

  return <section aria-labelledby="push-enrollment-title" className="rounded-2xl border border-[#e8e9f1] bg-white p-5 sm:p-6">
    <h2 id="push-enrollment-title" className="text-lg font-bold">Push notifications</h2>
    <p className="mt-1 text-sm text-[#858698]">Get a browser alert when your lecturers send an announcement. Signed in as {identity.fullName} · UGR {identity.ugr}.</p>
    <div className="mt-5 flex flex-wrap items-center gap-3">
      <button type="button" onClick={enable} disabled={busy !== null} className="flex min-h-11 items-center gap-2 rounded-xl bg-[#5046e5] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#4339d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5046e5] focus-visible:ring-offset-2 disabled:opacity-60">
        {busy === 'enable' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <Bell size={16} aria-hidden="true" />} Enable notifications
      </button>
      <button type="button" onClick={disable} disabled={busy !== null} className="flex min-h-11 items-center gap-2 rounded-xl border border-[#e0e1ea] px-4 py-3 text-sm font-semibold text-[#45495c] transition hover:bg-[#f7f6ff] disabled:opacity-60">
        {busy === 'disable' ? <LoaderCircle size={16} className="animate-spin" aria-hidden="true" /> : <BellOff size={16} aria-hidden="true" />} Turn off on this device
      </button>
    </div>
    {message && <p role={message.tone === 'error' ? 'alert' : 'status'} className={`mt-4 rounded-xl border p-3 text-sm ${message.tone === 'success' ? 'border-[#bde8d7] bg-[#effbf6] text-[#187451]' : 'border-[#f0c7c7] bg-[#fff3f3] text-[#a33b3b]'}`}>{message.text}</p>}
  </section>
}
