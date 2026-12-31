import { redirect } from 'next/navigation'
import { ShieldCheck } from 'lucide-react'
import { getActor, roleHome } from '@/lib/auth/actor'
import { adminExists } from '@/lib/auth/bootstrap'
import LoginForm from '@/components/auth/login-form'
import BrandPanel from '@/components/auth/brand-panel'

export const metadata = { title: 'Sign in' }
export const dynamic = 'force-dynamic'

export default async function LoginPage({ searchParams }: { searchParams: Promise<{ next?: string | string[] }> }) {
  const actor = await getActor()
  if (actor) redirect(roleHome(actor.user.role))
  if (!(await adminExists())) redirect('/setup')
  const params = await searchParams
  const nextValue = Array.isArray(params.next) ? params.next[0] : params.next
  const nextPath = nextValue && nextValue.startsWith('/') && !nextValue.startsWith('//') ? nextValue : undefined

  return (
    <main className="grid min-h-screen bg-background lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      <BrandPanel />
      <section className="flex items-center justify-center px-5 py-12 sm:px-10">
        <div className="w-full max-w-sm">
          <div className="mb-8 flex items-center gap-3 lg:hidden">
            <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
              <ShieldCheck size={21} aria-hidden="true" />
            </span>
            <span className="font-heading text-base font-bold">Attendly</span>
          </div>
          <p className="text-[11px] font-bold uppercase tracking-[.16em] text-primary">Welcome back</p>
          <h1 className="mt-1.5 text-balance font-heading text-3xl font-bold tracking-tight">Sign in to your workspace</h1>
          <p className="mt-2 text-sm leading-6 text-muted-foreground">
            {nextPath ? 'Sign in to continue to the page you opened.' : 'Use the account your administrator set up for you.'}
          </p>
          <LoginForm nextPath={nextPath} />
        </div>
      </section>
    </main>
  )
}
