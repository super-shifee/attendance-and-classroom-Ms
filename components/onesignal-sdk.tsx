'use client'

import { useSyncExternalStore } from 'react'
import Script from 'next/script'
import { ONESIGNAL_APP_ID, ONESIGNAL_SITE_ORIGIN } from '@/lib/onesignal-client'

const initScript = `window.OneSignalDeferred = window.OneSignalDeferred || []; window.OneSignalDeferred.push(function (OneSignal) { return OneSignal.init({ appId: ${JSON.stringify(ONESIGNAL_APP_ID)} }); });`

const subscribeToNothing = () => () => undefined
const isRegisteredOrigin = () => window.location.origin === ONESIGNAL_SITE_ORIGIN
const isServerRender = () => false

export default function OneSignalSdk() {
  const onRegisteredOrigin = useSyncExternalStore(subscribeToNothing, isRegisteredOrigin, isServerRender)
  if (!onRegisteredOrigin) return null

  return <>
    <Script id="onesignal-init" strategy="afterInteractive">{initScript}</Script>
    <Script id="onesignal-sdk" src="https://cdn.onesignal.com/sdks/web/v16/OneSignalSDK.page.js" strategy="afterInteractive" />
  </>
}
