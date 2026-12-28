'use client'

export default function Error({ reset }: { error: Error & { digest?: string }; reset: () => void }) {
  return <main className="grid min-h-screen place-items-center bg-[#f7f8fc] p-6"><section className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 text-center"><h1 className="text-xl font-bold">Could not load this course</h1><p className="mt-2 text-sm text-[#858698]">There was a problem loading the course from Supabase.</p><button onClick={() => reset()} className="mt-5 rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white">Try again</button></section></main>
}
