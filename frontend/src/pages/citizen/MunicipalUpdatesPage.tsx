import { CheckCircle2, Megaphone, Wrench } from 'lucide-react'
import { MUNICIPAL_UPDATES } from '@/utils/mockIssues'
import { cn } from '@/utils/cn'

const TYPE_META = {
  announcement: {
    label: 'Announcement',
    icon: Megaphone,
    iconBg: 'bg-primary/10 text-primary',
    pill: 'bg-primary/10 text-primary',
  },
  work_started: {
    label: 'Work Started',
    icon: Wrench,
    iconBg: 'bg-teal-50 text-teal-700',
    pill: 'bg-teal-50 text-teal-800',
  },
  resolved: {
    label: 'Resolved',
    icon: CheckCircle2,
    iconBg: 'bg-emerald-50 text-emerald-700',
    pill: 'bg-emerald-50 text-emerald-700',
  },
}

export function MunicipalUpdatesPage() {
  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
          Municipal Updates
        </h1>
        <p className="text-xs text-muted-foreground">
          Official announcements, active repair dispatches, and resolved complaint notices.
        </p>
      </div>

      <div className="divide-y divide-border">
        {MUNICIPAL_UPDATES.map((update) => {
          const meta = TYPE_META[update.type]
          const Icon = meta.icon

          return (
            <article
              key={update.id}
              className="flex gap-3.5 bg-card px-4 py-5 transition-colors hover:bg-slate-50/60 sm:px-5"
            >
              <div
                className={cn(
                  'mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-full',
                  meta.iconBg,
                )}
              >
                <Icon className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1 space-y-1.5">
                <div className="flex flex-wrap items-center gap-2 text-xs">
                  <span
                    className={cn(
                      'rounded-full px-2.5 py-0.5 text-[11px] font-semibold',
                      meta.pill,
                    )}
                  >
                    {meta.label}
                  </span>
                  <span className="font-semibold text-slate-700">
                    {update.department}
                  </span>
                  <span className="text-muted-foreground">· {update.timeAgo}</span>
                </div>
                <h2 className="text-[15px] font-bold text-slate-900">
                  {update.title}
                </h2>
                <p className="text-sm leading-relaxed text-slate-600">
                  {update.summary}
                </p>
                <div className="flex flex-wrap items-center gap-3 pt-1 text-xs text-muted-foreground">
                  <span className="font-medium text-teal-700">{update.ward}</span>
                  {update.ticketCode && (
                    <span className="font-mono text-[11px]">
                      Ref: #{update.ticketCode}
                    </span>
                  )}
                </div>
              </div>
            </article>
          )
        })}
      </div>
    </div>
  )
}
