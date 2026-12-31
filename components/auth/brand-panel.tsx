import { ShieldCheck } from 'lucide-react'

const roles = [
  { name: 'Students', detail: 'Check in by QR, follow attendance, see announcements.' },
  { name: 'Lecturers', detail: 'Open sessions, run QR codes, track their courses.' },
  { name: 'Heads of Department', detail: 'Oversee dept courses, people, timetables, reports.' },
  { name: 'Administrators', detail: 'Provision accounts, roles, and every department.' },
]

export default function BrandPanel() {
  return (
    <aside className="relative hidden flex-col justify-between overflow-hidden bg-foreground p-10 text-background lg:flex">
      <div className="flex items-center gap-3">
        <span className="grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground">
          <ShieldCheck size={21} aria-hidden="true" />
        </span>
        <div>
          <p className="font-heading text-base font-bold">Attendly</p>
          <p className="text-[10px] uppercase tracking-[.2em] text-background/55">Campus OS</p>
        </div>
      </div>

      <div className="max-w-md">
        <p className="text-balance font-heading text-4xl font-bold leading-[1.1] tracking-tight" aria-hidden="true">
          Every class, every role, one attendance record.
        </p>
        <p className="mt-4 text-sm leading-6 text-background/65">
          One signed-in workspace per role — each account only sees the courses, students, and reports it is responsible for.
        </p>

        <ul className="mt-10 divide-y divide-background/10 border-y border-background/10">
          {roles.map((role) => (
            <li key={role.name} className="flex items-baseline gap-4 py-3">
              <span className="w-40 shrink-0 font-heading text-sm font-bold text-background">{role.name}</span>
              <span className="text-xs leading-5 text-background/60">{role.detail}</span>
            </li>
          ))}
        </ul>
      </div>

      <p className="text-[11px] text-background/40">Attendance &amp; classroom management · academic year 2026/27</p>
    </aside>
  )
}
