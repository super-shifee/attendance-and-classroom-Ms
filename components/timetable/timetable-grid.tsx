import type { TimetableEntry } from '@/lib/data'
import { EmptyState } from '@/components/ui-kit'

export const WEEKDAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday']

export default function TimetableGrid({ entries }: { entries: TimetableEntry[] }) {
  if (!entries.length) {
    return <EmptyState title="No classes scheduled yet" description="Timetable slots appear here once your HOD (or administrator) adds them for the courses you see." />
  }
  const busyDays = new Set(entries.map((entry) => entry.dayOfWeek))
  const days = WEEKDAYS.map((label, index) => ({ label, index })).filter((day) => day.index < 5 || busyDays.has(day.index))

  return (
    <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
      {days.map((day) => {
        const slots = entries.filter((entry) => entry.dayOfWeek === day.index).sort((a, b) => a.startTime.localeCompare(b.startTime))
        return (
          <section key={day.label} className="rounded-2xl border border-border bg-card p-4">
            <h2 className="font-heading text-xs font-bold uppercase tracking-[.14em] text-muted-foreground">{day.label}</h2>
            <div className="mt-3 flex flex-col gap-2.5">
              {slots.length === 0 && <p className="rounded-xl bg-muted px-3 py-2.5 text-xs text-muted-foreground">No classes</p>}
              {slots.map((slot) => (
                <article key={slot.id} className="rounded-xl border border-border bg-background p-3">
                  <p className="tabular text-xs font-bold text-primary">{slot.startTime} – {slot.endTime}</p>
                  <p className="mt-1 font-heading text-sm font-bold leading-tight">{slot.courseCode}</p>
                  <p className="text-xs leading-5 text-muted-foreground">{slot.courseName}</p>
                  <p className="mt-2 text-[11px] leading-4 text-muted-foreground">
                    {slot.classroomName ? `${slot.classroomName}${slot.classroomCampus ? ` · ${slot.classroomCampus}` : ''}` : 'Room not set'}
                    <br />{slot.lecturerName}
                  </p>
                </article>
              ))}
            </div>
          </section>
        )
      })}
    </div>
  )
}
