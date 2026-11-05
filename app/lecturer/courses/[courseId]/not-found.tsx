import Link from 'next/link'

export default function CourseNotFound() {
  return <main className="grid min-h-screen place-items-center bg-[#f7f8fc] p-6"><section className="w-full max-w-md rounded-2xl border border-[#e8e9f1] bg-white p-6 text-center"><h1 className="text-xl font-bold">Course not found</h1><p className="mt-2 text-sm text-[#858698]">The selected course does not exist or is no longer available.</p><Link href="/lecturer/courses" className="mt-5 inline-block rounded-xl bg-[#5046e5] px-4 py-3 text-sm font-bold text-white">Back to My Courses</Link></section></main>
}
