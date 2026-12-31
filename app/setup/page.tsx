import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { getActor, roleHome } from '@/lib/auth/actor'
import { adminExists } from '@/lib/auth/bootstrap'
import SetupForm from '@/components/auth/setup-form'

export const metadata = { title: 'First-time setup' }
export const dynamic = 'force-dynamic'

export default async function SetupPage() {
  const actor = await getActor()
  if (actor) redirect(roleHome(actor.user.role))
  if (await adminExists()) redirect('/login')

  return (
    <main className="flex min-h-screen items-center justify-center bg-background px-5 py-12">
      <section className="w-full max-w-md rounded-3xl border border-border bg-card p-7 text-card-foreground shadow-[0_20px_50px_-30px_rgba(23,26,43,0.35)] sm:p-9">
        <div className="flex items-center gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
            <ShieldCheck size={21} aria-hidden="true" />
          </span>
          <div>
            <p className="font-heading text-base font-bold">Attendly</p>
            <p className="text-[10px] uppercase tracking-[.2em] text-muted-foreground">First-time setup</p>
          </div>
        </div>
        <h1 className="mt-7 text-balance font-heading text-2xl font-bold tracking-tight">Create the first administrator</h1>
        <p className="mt-2 text-sm leading-6 text-muted-foreground">
          This one-time page closes permanently once an administrator exists. From the admin workspace you can create departments, accounts, and invite links for everyone else.
        </p>
        <SetupForm />
      </section>
    </main>
  )
}
