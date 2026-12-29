import {
  Flame,
  MapPin,
  Megaphone,
  Search,
  Users,
} from 'lucide-react'
import { Link, useNavigate } from 'react-router-dom'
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
    <div className={cn('space-y-4', compact && 'grid gap-4 space-y-0 sm:grid-cols-2')}>
      {/* A. Trending Civic Issues */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Flame className="h-4 w-4 text-orange-500" />
            Trending Civic Issues
          </h2>
          <Link
            to="/explore"
            className="text-xs font-semibold text-primary hover:underline"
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
              className="block w-full cursor-pointer py-2.5 text-left transition-colors first:pt-0 last:pb-0 hover:text-primary"
            >
              <div className="flex items-center justify-between gap-2 text-[11px] font-medium text-muted-foreground">
                <span className="text-teal-700">{item.category}</span>
                <span className="tabular-nums font-semibold text-slate-600">
                  {item.affectedCount} affected
                </span>
              </div>
              <p className="mt-0.5 line-clamp-2 text-xs font-semibold leading-snug text-slate-900">
                {item.title}
              </p>
              <p className="mt-0.5 text-[11px] text-muted-foreground">
                {item.ward} · {item.locality}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* B. Nearby Reported Issues */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <h2 className="mb-3 flex items-center gap-2 text-sm font-bold text-slate-900">
          <MapPin className="h-4 w-4 text-teal-600" />
          Nearby Reported Issues
        </h2>

        <div className="space-y-3">
          {nearby.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => openIssueDetails(item)}
              className="block w-full cursor-pointer rounded-xl p-1.5 text-left transition-colors hover:bg-muted/70"
            >
              <div className="flex items-start justify-between gap-2">
                <p className="line-clamp-1 text-xs font-semibold text-slate-900">
                  {item.title}
                </p>
                <span className="shrink-0 text-[11px] font-medium text-teal-700 tabular-nums">
                  {item.distanceKm} km
                </span>
              </div>
              <div className="mt-1 flex items-center justify-between gap-2 text-[11px] text-muted-foreground">
                <span>{item.timeAgo}</span>
                <StatusPill status={item.status} className="py-0.5 text-[10px]" />
              </div>
            </button>
          ))}
        </div>
      </section>

      {/* C. Municipal Updates */}
      <section className="rounded-2xl border border-border bg-card p-4">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="flex items-center gap-2 text-sm font-bold text-slate-900">
            <Megaphone className="h-4 w-4 text-primary" />
            Municipal Updates
          </h2>
          <Link
            to="/municipal-updates"
            className="text-xs font-semibold text-primary hover:underline"
          >
            More
          </Link>
        </div>

        <div className="space-y-2.5">
          {MUNICIPAL_UPDATES.slice(0, 3).map((update) => (
            <div
              key={update.id}
              className="rounded-xl bg-slate-50/90 p-2.5 text-xs"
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
              <p className="mt-1 font-semibold leading-snug text-slate-900">
                {update.title}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* D. Community Impact (compact card) */}
      <section className="rounded-2xl border border-primary/15 bg-gradient-to-br from-white to-accent/40 p-4">
        <h2 className="mb-2.5 flex items-center gap-2 text-sm font-bold text-slate-900">
          <Users className="h-4 w-4 text-primary" />
          Community Impact
        </h2>
        <div className="grid grid-cols-3 divide-x divide-border/80 text-center">
          <div className="px-1">
            <p className="text-lg font-extrabold tracking-tight text-primary tabular-nums">
              {totalAffected}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              Affected
            </p>
          </div>
          <div className="px-1">
            <p className="text-lg font-extrabold tracking-tight text-slate-900 tabular-nums">
              {issues.length}
            </p>
            <p className="text-[10px] font-medium text-muted-foreground">
              Reported
            </p>
          </div>
          <div className="px-1">
            <p className="text-lg font-extrabold tracking-tight text-emerald-700 tabular-nums">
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
  const { searchQuery, setSearchQuery } = useCivicFeed()
  const navigate = useNavigate()

  return (
    <aside
      aria-label="Civic insights and updates"
      className="hidden w-[336px] shrink-0 xl:block"
    >
      <div className="sticky top-0 flex max-h-screen flex-col gap-4 overflow-y-auto px-4 py-3">
        {/* Search Pill */}
        <form
          onSubmit={(e) => {
            e.preventDefault()
            navigate('/explore')
          }}
          className="relative flex items-center"
        >
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search civic issues or wards"
            aria-label="Search CivicConnect"
            className="h-10 w-full rounded-full border border-border bg-card pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
        </form>

        <RightPanelSections />

        <p className="px-2 pb-4 text-[11px] text-muted-foreground">
          CivicConnect UI Preview · Mock data &amp; local React state only
        </p>
      </div>
    </aside>
  )
}
