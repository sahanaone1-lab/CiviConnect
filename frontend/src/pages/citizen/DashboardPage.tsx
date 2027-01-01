import { useEffect, useMemo, useState } from 'react'
import { SlidersHorizontal } from 'lucide-react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { Link } from 'react-router-dom'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { FeedEnd, useCivicFeed } from '@/hooks/useCivicFeed'

const blank = { category: '', priority: '', status: '', locality: '', sort: '' }

const CATEGORY_OPTIONS = [
  'Roads & Potholes',
  'Garbage & Sanitation',
  'Drainage & Waterlogging',
  'Water Leakage',
  'Streetlights',
  'Footpaths & Parks',
  'Other',
]

function priorityBand(priority: string, category: string) {
  if (priority === 'critical' || priority === 'high' || priority === 'low')
    return priority
  return category === 'Footpaths & Parks' || category === 'Other'
    ? 'low'
    : 'high'
}

export function DashboardPage() {
  const {
    issues: all,
    hasMore,
    setFiltered,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
  } = useCivicFeed()

  const [open, toggle] = useState(false)
  const [draft, edit] = useState(blank)
  const [filters, apply] = useState(blank)
  const active = Object.values(filters).some(Boolean)

  useEffect(() => {
    setFiltered(active)
    return () => setFiltered(false)
  }, [active, setFiltered])

  const localities = useMemo(
    () =>
      [...new Set(all.map((i) => i.locality.trim()).filter(Boolean))].sort(),
    [all],
  )

  const issues = useMemo(() => {
    const query = filters.locality.trim().toLowerCase()
    const filtered = all.filter((i) => {
      const status =
        i.status === 'resolved'
          ? 'Resolved'
          : i.status === 'in_progress'
            ? 'In Progress'
            : 'Pending'
      return (
        (!filters.category || filters.category === i.category) &&
        (!filters.priority ||
          filters.priority === priorityBand(i.priority, i.category)) &&
        (!filters.status || filters.status === status) &&
        (!query || i.locality.toLowerCase().includes(query))
      )
    })
    return filters.sort === 'Most Affected Citizens'
      ? [...filtered].sort(
          (a, b) =>
            b.affectedCount - a.affectedCount || b.createdAtMs - a.createdAtMs,
        )
      : [...filtered].sort((a, b) => b.createdAtMs - a.createdAtMs)
  }, [all, filters])

  const selectClass =
    'mt-1 block w-full rounded-lg border border-border bg-card px-2.5 py-2 text-sm text-foreground'

  return (
    <div className="flex flex-col">
      <header className="sticky top-14 md:top-0 z-20 flex h-12 md:h-16 items-center justify-between border-b bg-card/95 px-5 backdrop-blur-md">
        <h1 className="font-bold text-xl">Home</h1>
        <button
          type="button"
          aria-expanded={open}
          className="flex cursor-pointer items-center gap-2 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-primary transition-colors hover:bg-muted"
          onClick={() => {
            edit(filters)
            toggle(!open)
          }}
        >
          <SlidersHorizontal size={15} aria-hidden="true" />
          {active ? 'Filters · Active' : 'Filters'}
        </button>
      </header>
      {open && (
        <form
          className="grid gap-3 border-b border-border bg-card p-4 text-xs sm:grid-cols-2"
          onSubmit={(e) => {
            e.preventDefault()
            apply(draft)
            toggle(false)
          }}
        >
          <label className="font-semibold text-foreground">
            Issue Category
            <select
              className={selectClass}
              value={draft.category}
              onChange={(e) => edit({ ...draft, category: e.target.value })}
            >
              <option value="">All Issues</option>
              {CATEGORY_OPTIONS.map((v) => (
                <option key={v} value={v}>
                  {v}
                </option>
              ))}
            </select>
          </label>
          <label className="font-semibold text-foreground">
            Priority
            <select
              className={selectClass}
              value={draft.priority}
              onChange={(e) => edit({ ...draft, priority: e.target.value })}
            >
              <option value="">All</option>
              <option value="critical">Critical</option>
              <option value="high">High</option>
              <option value="low">Low</option>
            </select>
          </label>
          <label className="font-semibold text-foreground">
            Complaint Status
            <select
              className={selectClass}
              value={draft.status}
              onChange={(e) => edit({ ...draft, status: e.target.value })}
            >
              <option value="">All</option>
              <option value="Pending">Pending</option>
              <option value="In Progress">In Progress</option>
              <option value="Resolved">Resolved</option>
            </select>
          </label>
          <label className="font-semibold text-foreground">
            Sort By
            <select
              className={selectClass}
              value={draft.sort}
              onChange={(e) => edit({ ...draft, sort: e.target.value })}
            >
              <option value="">Recently Reported</option>
              <option value="Most Affected Citizens">
                Most Affected Citizens
              </option>
            </select>
          </label>
          <label className="font-semibold text-foreground sm:col-span-2">
            Location or Locality
            <input
              list="feed-localities"
              className={selectClass}
              placeholder="Location or locality"
              value={draft.locality}
              onChange={(e) => edit({ ...draft, locality: e.target.value })}
            />
            <datalist id="feed-localities">
              {localities.map((loc) => (
                <option key={loc} value={loc} />
              ))}
            </datalist>
          </label>
          <div className="flex flex-wrap items-center gap-2 sm:col-span-2">
            <button
              type="submit"
              className="cursor-pointer rounded-full bg-primary px-4 py-1.5 text-xs font-semibold text-white hover:opacity-95"
            >
              Apply Filters
            </button>
            <button
              type="button"
              className="cursor-pointer rounded-full border border-border px-4 py-1.5 text-xs font-semibold text-foreground hover:bg-muted"
              onClick={() => {
                edit(blank)
                apply(blank)
                toggle(false)
              }}
            >
              Clear Filters
            </button>
            {active && hasMore && (
              <span className="text-muted-foreground">
                Checking all reports…
              </span>
            )}
          </div>
        </form>
      )}
      {active && !open && issues.length > 0 && (
        <div className="flex items-center justify-between border-b border-border bg-muted/40 px-5 py-2 text-xs text-muted-foreground">
          <span>
            Showing {issues.length}{' '}
            {issues.length === 1 ? 'report' : 'reports'}
            {hasMore ? ' · Loading more records…' : ''}
          </span>
          <button
            type="button"
            className="cursor-pointer font-semibold text-primary hover:underline"
            onClick={() => {
              edit(blank)
              apply(blank)
            }}
          >
            Clear Filters
          </button>
        </div>
      )}
      {/* Clean Single-Column Community Feed */}
      {issues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-foreground">
            {active
              ? hasMore
                ? 'Searching remaining reports…'
                : 'No matching reports found.'
              : 'No reports yet. Be the first to share a local issue.'}
          </p>
          {active ? (
            !open && (
              <button
                type="button"
                className="pill mt-5 cursor-pointer"
                onClick={() => {
                  edit(blank)
                  apply(blank)
                }}
              >
                Clear Filters
              </button>
            )
          ) : (
            <Link to="/report" className="pill mt-5">
              Report an Issue
            </Link>
          )}
        </div>
      ) : (
        <div>
          {issues.map((issue, index) => (
            <IssuePostCard
              key={issue.id}
              issue={issue}
              priority={index < 2}
              showMetadata={false}
              onToggleAffected={toggleAffected}
              onToggleBookmark={toggleBookmark}
              onToggleFollow={toggleFollow}
              onShare={incrementShare}
            />
          ))}
        </div>
      )}

      <FeedEnd />
      {/* Mobile & Tablet Inline Civic Digest */}
      <div className="border-t border-border bg-background p-4 lg:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}
