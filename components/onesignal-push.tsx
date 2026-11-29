'use client'

import { useCallback, useRef, useState } from 'react'
import Script from 'next/script'
import { Bell, BellRing } from 'lucide-react'

const ONESIGNAL_APP_ID = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID

type PushSubscriptionEvent = { current: { optedIn: boolean; id?: string | null } }
type OneSignalInstance = {
  init: (options: { appId: string }) => Promise<void>
  Slidedown: { promptPush: () => Promise<void> }
  User: { PushSubscription: {
    optedIn: boolean
    id?: string | null
    addEventListener: (event: 'change', callback: (event: PushSubscriptionEvent) => void) => void
  } }
}

declare global {
  interface Window {
    OneSignalDeferred?: Array<(OneSignal: OneSignalInstance) => void | Promise<void>>
  }
}

type PushState = 'loading' | 'ready' | 'subscribed' | 'denied' | 'error'

export default function OneSignalPush() {
  const [pushState, setPushState] = useState<PushState>('loading')
  const [subscriptionId, setSubscriptionId] = useState('')
  const [copied, setCopied] = useState(false)
  const initializationQueued = useRef(false)

  const initialize = useCallback(() => {
    if (initializationQueued.current) return
    initializationQueued.current = true

    if (!ONESIGNAL_APP_ID || !('Notification' in window)) {
      setPushState('error')
      return
    }

    const queue = window.OneSignalDeferred ?? []
    queue.push(async (OneSignal) => {
      try {
        await OneSignal.init({ appId: ONESIGNAL_APP_ID })
        const subscription = OneSignal.User.PushSubscription
        setSubscriptionId(subscription.id ?? '')
        setPushState(subscription.optedIn ? 'subscribed' : Notification.permission === 'denied' ? 'denied' : 'ready')
        subscription.addEventListener('change', (event) => {
          setSubscriptionId(event.current.id ?? '')
          setPushState(event.current.optedIn ? 'subscribed' : Notification.permission === 'denied' ? 'denied' : 'ready')
        })
      } catch {
        setPushState('error')
      }
    })
    window.OneSignalDeferred = queue
  }, [])

  const requestPush = useCallback(() => {
    const queue = window.OneSignalDeferred
    if (!queue) return
    queue.push(async (OneSignal) => {
      try {
        await OneSignal.Slidedown.promptPush()
        setPushState(OneSignal.User.PushSubscription.optedIn ? 'subscribed' : Notification.permission === 'denied' ? 'denied' : 'ready')
      } catch {
        setPushState('error')
      }
    })
  }, [])

  if (pushState === 'error') return <div role="status" className="fixed bottom-4 right-4 z-40 max-w-sm rounded-2xl border border-amber-200 bg-white px-4 py-3 text-sm text-amber-900 shadow-lg">Push notifications are unavailable here. Check that this site is registered in OneSignal and that browser notifications are supported.</div>

  return <>
    <Script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" strategy="afterInteractive" onReady={initialize} />
    {pushState !== 'loading' && <div className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)]">
      {pushState === 'subscribed' ? <div role="status" className="max-w-72 rounded-2xl border border-emerald-200 bg-white px-4 py-3 text-sm font-semibold text-emerald-700 shadow-lg"><div className="flex items-center gap-2"><BellRing size={17} aria-hidden="true" /> Notifications enabled</div>{subscriptionId && <button type="button" onClick={() => navigator.clipboard.writeText(subscriptionId).then(() => setCopied(true)).catch(() => setCopied(false))} className="mt-2 block break-all text-left text-[10px] font-medium text-slate-500 underline underline-offset-2">{copied ? 'Subscription ID copied' : `Copy subscription ID: ${subscriptionId}`}</button>}</div> : pushState === 'denied' ? <div role="status" className="rounded-2xl border border-slate-200 bg-white px-4 py-3 text-xs text-slate-600 shadow-lg">Notifications are blocked in your browser settings.</div> : <button type="button" onClick={requestPush} className="flex min-h-11 items-center gap-2 rounded-full bg-[#5046e5] px-4 py-3 text-sm font-semibold text-white shadow-lg transition hover:bg-[#4339d0] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#5046e5] focus-visible:ring-offset-2" aria-label="Enable push notifications"><Bell size={17} aria-hidden="true" /> Enable notifications</button>}
    </div>}
  </>
}
