import { Megaphone } from 'lucide-react'
import type { AnnouncementItem } from '@/lib/data'
import { EmptyState } from '@/components/ui-kit'

export default function AnnouncementFeed({ items, emptyTitle = 'No announcements yet' }: { items: AnnouncementItem[]; emptyTitle?: string }) {
  if (!items.length) {
    return <EmptyState title={emptyTitle} description="Announcements from your lecturers, HOD, or administration will appear here." />
  }
  return (
    <ol className="flex flex-col gap-3">
      {items.map((item) => (
        <li key={item.id}>
          <article className="rounded-2xl border border-border bg-card p-5">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div className="flex items-center gap-2">
                <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-secondary text-secondary-foreground" aria-hidden="true">
                  <Megaphone size={15} />
                </span>
                <h2 className="font-heading text-base font-bold tracking-tight">{item.title}</h2>
              </div>
              <time dateTime={item.createdAt} className="text-xs text-muted-foreground">
                {new Date(item.createdAt).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })}
              </time>
            </div>
            <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-foreground/85">{item.message}</p>
            <p className="mt-4 text-xs text-muted-foreground">
              {item.authorName}
              {item.courseCode ? ` · ${item.courseCode} ${item.courseName ?? ''}` : ''}
            </p>
          </article>
        </li>
      ))}
    </ol>
  )
}
