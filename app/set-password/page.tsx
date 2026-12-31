import Link from 'next/link'
import { KeyRound } from 'lucide-react'
import { inviteIsUsable } from '@/lib/auth/invites'
import { roleLabel } from '@/lib/auth/actor'
import SetPasswordForm from '@/components/auth/set-password-form'

export const metadata = { title: 'Set your password' }
export const dynamic = 'force-dynamic'

export default async function SetPasswordPage({ searchParams }: { searchParams: Promise<{ token?: string | string[] }> }) {
  const params = await searchParams
  const rawToken = Array.isArray(params.token) ? params.token[0] : params.token
  const token = typeof rawToken === 'string' ? rawToken.trim() : ''
  let invite: Awaited<ReturnType<typeof inviteIsUsable>> = null
  let dbError = false
  if (token) {
    try { invite = await inviteIsUsable(token) } catch { dbError = true }
  }

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-card-foreground shadow-[0_20px_50px_-30px_rgba(23,26,43,0.35)] sm:p-9">
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <KeyRound size={19} aria-hidden="true" />
        </span>
        {invite ? (
          <>
            <h1 className="mt-6 text-balance font-heading text-2xl font-bold tracking-tight">Set your password</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {invite.name} · {invite.email} — {roleLabel(invite.role)}. This single-use link expires 24 hours after it was created.
            </p>
            <SetPasswordForm token={token} />
          </>
        ) : (
          <>
            <h1 className="mt-6 text-balance font-heading text-2xl font-bold tracking-tight">This link cannot be used</h1>
            <p className="mt-2 text-sm leading-6 text-muted-foreground">
              {dbError
                ? 'The account service is unavailable right now. Try again shortly.'
                : 'The invite link is invalid, has already been used, or has expired. Ask your administrator or HOD to issue a new one.'}
            </p>
            <Link href="/login" className="mt-6 inline-flex h-11 items-center rounded-xl border border-border px-4 text-sm font-bold text-primary hover:bg-accent">
              Go to sign in
            </Link>
          </>
        )}
      </section>
    </main>
  )
}
