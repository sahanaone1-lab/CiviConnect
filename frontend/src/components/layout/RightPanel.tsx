import { Flame, MapPin, Megaphone, Users } from 'lucide-react'
import { Link } from 'react-router-dom'
import { StatusPill } from '@/components/feed/StatusPill'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import { MUNICIPAL_UPDATES } from '@/utils/mockIssues'

interface RightPanelSectionsProps {
  compact?: boolean
}

export function RightPanelSections({ compact = false }: RightPanelSectionsProps) {
  const { issues, openIssueDetails } = useCivicFeed()

  const trending = [...issues]
    .sort((a, b) => b.affectedCount - a.affectedCount)
    .slice(0, 3)

  const nearby = [...issues]
    .sort((a, b) => a.distanceKm - b.distanceKm)
    .slice(0, 3)

  const totalAffected = issues.reduce((sum, item) => sum + item.affectedCount, 0)
  const totalResolved = issues.filter((item) => item.status === 'resolved').length

  return (
    <div className={cn('space-y-3.5', compact && 'grid gap-3.5 space-y-0 sm:grid-cols-2')}>
      {/* Trending Civic Issues */}
      <section className="rounded-2xl border border-border bg-card p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
            <Flame className="h-3.5 w-3.5 text-orange-500" />
            Trending Civic Issues
          </h2>
          <Link
            to="/explore"
            className="text-[11px] font-semibold text-primary hover:underline"
          >
            See all
          </Link>
        </div>

        <div className="divide-y divide-border/70">
          {trending.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openIssueDetails(item)}
              className="block w-full cursor-pointer py-2 text-left transition-colors first:pt-0 last:pb-0 hover:text-primary"
            >
              <div className="flex items-center justify-between gap-2 text-[10.5px] font-medium text-muted-foreground">
                <span className="truncate text-teal-700">{item.category}</span>
                <span className="shrink-0 font-semibold text-slate-600 tabular-nums">
                  {item.affectedCount} affected
                </span>
              </div>
              <p className="mt-0.5 truncate text-xs font-semibold text-slate-900">
                {item.title}
              </p>
              <p className="text-[10.5px] text-muted-foreground">
                {item.ward} · {item.locality}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Nearby Reported Issues */}
      <section className="rounded-2xl border border-border bg-card p-3.5">
        <h2 className="mb-2.5 flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
          <MapPin className="h-3.5 w-3.5 text-teal-600" />
          Nearby Reported Issues
        </h2>

        <div className="space-y-2">
          {nearby.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openIssueDetails(item)}
              className="block w-full cursor-pointer rounded-xl p-1.5 text-left transition-colors hover:bg-muted/70"
            >
              <div className="flex items-center justify-between gap-2">
                <p className="truncate text-xs font-semibold text-slate-900">
                  {item.title}
                </p>
                <span className="shrink-0 text-[10.5px] font-medium text-teal-700 tabular-nums">
                  {item.distanceKm} km
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[10.5px] text-muted-foreground">
                <span>{item.timeAgo}</span>
                <StatusPill status={item.status} className="py-0.5 text-[10px]" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* Municipal Updates */}
      <section className="rounded-2xl border border-border bg-card p-3.5">
        <div className="mb-2.5 flex items-center justify-between">
          <h2 className="flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
            <Megaphone className="h-3.5 w-3.5 text-primary" />
            Municipal Updates
          </h2>
          <Link
            to="/municipal-updates"
            className="text-[11px] font-semibold text-primary hover:underline"
          >
            More
          </Link>
        </div>

        <div className="space-y-2">
          {MUNICIPAL_UPDATES.slice(0, 3).map((update) => (
            <div
              key={update.id}
              className="rounded-xl bg-slate-50/90 px-2.5 py-2 text-xs"
            >
              <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide">
                <span
                  className={cn(
                    update.type === 'resolved'
                      ? 'text-emerald-700'
                      : update.type === 'work_started'
                        ? 'text-teal-700'
                        : 'text-primary',
                  )}
                >
                  {update.type === 'resolved'
                    ? 'Resolved'
                    : update.type === 'work_started'
                      ? 'Work Started'
                      : 'Announcement'}
                </span>
                <span className="font-normal normal-case text-muted-foreground">
                  {update.timeAgo}
                </span>
              </div>
              <p className="mt-0.5 truncate font-semibold text-slate-900">
                {update.title}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* Community Impact (compact card) */}
      <section className="rounded-2xl border border-primary/15 bg-gradient-to-br from-white to-accent/35 p-3.5">
        <h2 className="mb-2 flex items-center gap-1.5 text-[13px] font-bold text-slate-900">
          <Users className="h-3.5 w-3.5 text-primary" />
          Community Impact
        </h2>
        <div className="grid grid-cols-3 divide-x divide-border/80 text-center">
          <div className="px-1">
            <p className="text-base font-extrabold tracking-tight text-primary tabular-nums">
              {totalAffected}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              Affected
            </p>
          </div>
          <div className="px-1">
            <p className="text-base font-extrabold tracking-tight text-slate-900 tabular-nums">
              {issues.length}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              Reported
            </p>
          </div>
          <div className="px-1">
            <p className="text-base font-extrabold tracking-tight text-emerald-700 tabular-nums">
              {totalResolved}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              Resolved
            </p>
          </div>
        </div>
      </section>
    </div>
  )
}

export function RightPanel() {
  return (
    <aside
      aria-label="Civic insights and updates"
      className="sticky top-0 hidden h-dvh w-[308px] shrink-0 self-start lg:block xl:w-[320px]"
    >
      <div className="flex h-full flex-col gap-3.5 overflow-y-auto px-3.5 py-4">
        <RightPanelSections />

        <p className="px-2 pb-4 text-[10.5px] text-muted-foreground">
          CivicConnect UI Preview · Mock data &amp; local state
        </p>
      </div>
    </aside>
  )
}
