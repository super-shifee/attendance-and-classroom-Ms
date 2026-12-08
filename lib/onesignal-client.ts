export type OneSignalSdk = {
  login: (externalId: string, identityToken?: string) => Promise<unknown>
  logout: () => Promise<unknown>
  Notifications: { requestPermission: () => Promise<unknown> }
  User: { PushSubscription: { id?: string | null; optedIn: boolean } }
}

type OneSignalTask = (sdk: OneSignalSdk) => void

declare global {
  interface Window {
    OneSignalDeferred?: OneSignalTask[]
  }
}

export const ONESIGNAL_APP_ID = process.env.NEXT_PUBLIC_ONESIGNAL_APP_ID?.trim() || '956413db-8195-423e-a673-4eea2845ca7d'
export const ONESIGNAL_SITE_ORIGIN = 'https://attendly-one-weld.vercel.app'

export function runWithOneSignal<T>(task: (sdk: OneSignalSdk) => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    window.OneSignalDeferred = window.OneSignalDeferred ?? []
    window.OneSignalDeferred.push((sdk) => {
      task(sdk).then(resolve, reject)
    })
  })
}
