'use client'

import { useState } from 'react'
import StudentAnnouncements from '@/components/student-announcements'
import StudentIdentityForm, { type VerifiedStudentIdentity } from '@/components/student-identity-form'
import StudentPushEnrollment from '@/components/student-push-enrollment'

export default function StudentNotifications() {
  const [identity, setIdentity] = useState<VerifiedStudentIdentity | null>(null)

  return <main className="min-h-screen bg-[#f7f8fc] p-6 text-[#15152a] sm:p-10">
    <div className="mx-auto max-w-3xl">
      <p className="text-[11px] font-bold uppercase tracking-[.17em] text-[#5046e5]">Attendly Campus OS</p>
      <h1 className="mt-2 text-3xl font-bold">Announcements</h1>
      <p className="mt-2 text-sm text-[#858698]">Academic announcements from your lecturers. Verify your registration number to see your announcements and turn on push alerts for this device.</p>

      <div className="mt-8 space-y-6">
        {identity ? <>
          <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-[#e8e9f1] bg-white px-4 py-3 text-sm">
            <p>Verified as <span className="font-semibold">{identity.fullName}</span> · {identity.ugr}</p>
            <button type="button" onClick={() => setIdentity(null)} className="text-xs font-semibold text-[#5046e5] underline underline-offset-2">Use a different registration number</button>
          </div>
          <StudentPushEnrollment identity={identity} />
          <section aria-labelledby="announcements-title">
            <h2 id="announcements-title" className="mb-4 text-lg font-bold">Your announcements</h2>
            <StudentAnnouncements studentId={identity.studentId} />
          </section>
        </> : <StudentIdentityForm onVerified={setIdentity} />}
      </div>
    </div>
  </main>
}
