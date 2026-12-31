'use client'

import { useCallback, useEffect, useRef, useState } from 'react'
import Script from 'next/script'
import { Bell, BellRing } from 'lucide-react'

const ONESIGNAL_APP_ID = '956413db-8195-423e-a673-4eea2845ca7d'
const ONESIGNAL_SITE_ORIGIN = 'https://attendly-one-weld.vercel.app'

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

export default function OneSignalPush({ linkForStudent = false }: { linkForStudent?: boolean }) {
  const [pushState, setPushState] = useState<PushState>('loading')
  const [subscriptionId, setSubscriptionId] = useState('')
  const initializationQueued = useRef(false)
  const linkedSubscriptionId = useRef('')

  const initialize = useCallback(() => {
    if (initializationQueued.current) return
    initializationQueued.current = true

    if (window.location.origin !== ONESIGNAL_SITE_ORIGIN || !('Notification' in window)) {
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

  // A signed-in student's browser subscription is linked to their own record
  // automatically; the API ignores any client-supplied student id.
  useEffect(() => {
    if (!linkForStudent || pushState !== 'subscribed' || !subscriptionId) return
    if (linkedSubscriptionId.current === subscriptionId) return
    linkedSubscriptionId.current = subscriptionId
    fetch('/api/notifications/subscriptions', {
      method: 'PUT',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ subscriptionId }),
    }).catch(() => { linkedSubscriptionId.current = '' })
  }, [linkForStudent, pushState, subscriptionId])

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

  if (pushState === 'error') return null

  return <>
    <Script src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" strategy="afterInteractive" onReady={initialize} />
    {pushState !== 'loading' && <div className="fixed bottom-4 right-4 z-40 max-w-[calc(100vw-2rem)]">
      {pushState === 'subscribed' ? <div role="status" className="max-w-72 rounded-2xl border border-success/30 bg-card px-4 py-3 text-sm font-semibold text-success shadow-lg"><div className="flex items-center gap-2"><BellRing size={17} aria-hidden="true" /> Notifications enabled</div></div> : pushState === 'denied' ? <div role="status" className="rounded-2xl border border-border bg-card px-4 py-3 text-xs text-muted-foreground shadow-lg">Notifications are blocked in your browser settings.</div> : <button type="button" onClick={requestPush} className="flex min-h-11 items-center gap-2 rounded-full bg-primary px-4 py-3 text-sm font-semibold text-primary-foreground shadow-lg transition hover:bg-primary/90 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2" aria-label="Enable push notifications"><Bell size={17} aria-hidden="true" /> Enable notifications</button>}
    </div>}
  </>
}
