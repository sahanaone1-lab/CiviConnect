import { useEffect } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useMemo, useState } from 'react'
import { Flame, RotateCcw, Search, SlidersHorizontal, X } from 'lucide-react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import type { IssueCategory, IssuePriority } from '@/types/issue'

const CATEGORIES: Array<'All' | IssueCategory> = [
  'All',
  'Roads & Potholes',
  'Garbage & Sanitation',
  'Water Leakage',
  'Streetlights',
  'Drainage & Waterlogging',
  'Footpaths & Parks',
  'Other',
]

const PRIORITIES: Array<'all' | IssuePriority> = [
  'all',
  'critical',
  'high',
  'medium',
  'low',
]

export function ExplorePage() {
  const {
    issues,
    hasMore,
    searchQuery,
    setSearchQuery,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const [params, setParams] = useSearchParams()
  useEffect(() => {
    const ticket = params.get('issue')
    if (!ticket) return
    const item = issues.find((i) => i.ticketCode === ticket)
    if (!item && hasMore) return
    if (item) openIssueDetails(item)
    else setSearchQuery(ticket)
    setParams({}, { replace: true })
  }, [params, issues, hasMore])
  const [category, setCategory] = useState<'All' | IssueCategory>('All')
  const [priority, setPriority] = useState<'all' | IssuePriority>('all')
  const [sortBy, setSortBy] = useState<'affected' | 'newest'>('affected')
  const [showMoreFilters, setShowMoreFilters] = useState(false)

  const extraFilterCount =
    (priority !== 'all' ? 1 : 0) + (sortBy !== 'affected' ? 1 : 0)
  const hasAnyFilter =
    Boolean(searchQuery.trim()) || category !== 'All' || extraFilterCount > 0

  function handleClearAll() {
    setSearchQuery('')
    setCategory('All')
    setPriority('all')
    setSortBy('affected')
  }

  const filtered = useMemo(() => {
    const q = searchQuery.trim().toLowerCase()
    const matches = issues.filter((item) => {
      const okCat = category === 'All' || item.category === category
      const okPri = priority === 'all' || item.priority === priority
      const okQuery =
        !q ||
        item.ticketCode.toLowerCase().includes(q) ||
        item.demo?.detection.toLowerCase().includes(q) ||
        item.status.replace('_', ' ').includes(q) ||
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
        item.locality.toLowerCase().includes(q) ||
        item.ward.toLowerCase().includes(q) ||
        item.department.toLowerCase().includes(q)
      return okCat && okPri && okQuery
    })

    return [...matches].sort((a, b) =>
      sortBy === 'affected'
        ? b.affectedCount - a.affectedCount
        : b.createdAtMs - a.createdAtMs,
    )
  }, [issues, searchQuery, category, priority, sortBy])

  return (
    <div className="flex flex-col">
      {/* Sticky Header with Clearly Visible Search Bar & Category Filters */}
      <div className="sticky top-14 z-20 space-y-3 border-b border-border bg-card/95 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-foreground">
              Explore Issues
            </h1>
            <p className="text-xs text-muted-foreground">
              {filtered.length} matching civic{' '}
              {filtered.length === 1 ? 'issue' : 'issues'}
            </p>
          </div>

          <button
            type="button"
            onClick={() => setShowMoreFilters((prev) => !prev)}
            aria-expanded={showMoreFilters}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-semibold transition-colors',
              showMoreFilters || extraFilterCount > 0
                ? 'border-primary bg-accent text-primary'
                : 'border-border bg-card text-foreground hover:bg-muted',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Sort &amp; Priority</span>
            {extraFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white">
                {extraFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Clearly Visible Search Bar */}
        <div className="relative flex w-full items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by title, description, category, or location..."
            aria-label="Search civic issues"
            className="h-10 w-full rounded-full border border-border bg-muted/85 pl-10 pr-10 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:bg-card focus:outline-none focus:ring-2 focus:ring-primary/15"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              aria-label="Clear search"
              className="absolute right-2.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          )}
        </div>

        {/* Mobile-friendly Category Filters Row */}
        <div className="-mx-1 flex items-center gap-1.5 overflow-x-auto px-1 pb-0.5">
          {CATEGORIES.map((cat) => (
            <button
              key={cat}
              type="button"
              onClick={() => setCategory(cat)}
              className={cn(
                'shrink-0 cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                category === cat
                  ? 'border-primary bg-primary text-white'
                  : 'border-border bg-card text-muted-foreground hover:bg-muted',
              )}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Expandable Priority & Sorting Controls */}
        {showMoreFilters && (
          <div className="flex flex-col gap-3 rounded-xl border border-border bg-muted/85 p-3 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex flex-wrap items-center gap-1.5 text-xs">
              <span className="mr-1 font-semibold text-foreground">
                Priority:
              </span>
              {PRIORITIES.map((p) => (
                <button
                  key={p}
                  type="button"
                  onClick={() => setPriority(p)}
                  className={cn(
                    'cursor-pointer rounded-full border px-2.5 py-1 font-medium capitalize transition-colors',
                    priority === p
                      ? 'border-primary bg-primary text-white'
                      : 'border-border bg-card text-muted-foreground hover:bg-muted',
                  )}
                >
                  {p}
                </button>
              ))}
            </div>

            <div className="inline-flex w-fit rounded-full border border-border bg-card p-0.5 text-xs font-medium">
              <button
                type="button"
                onClick={() => setSortBy('affected')}
                className={cn(
                  'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 transition-colors',
                  sortBy === 'affected'
                    ? 'bg-accent font-semibold text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                <Flame className="h-3 w-3" />
                Most Affected
              </button>
              <button
                type="button"
                onClick={() => setSortBy('newest')}
                className={cn(
                  'cursor-pointer rounded-full px-3 py-1 transition-colors',
                  sortBy === 'newest'
                    ? 'bg-accent font-semibold text-primary'
                    : 'text-muted-foreground hover:text-foreground',
                )}
              >
                Newest
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results Feed */}
      {filtered.length === 0 ? (
        <div className="px-6 py-20 text-center">
          <div className="mx-auto mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted text-muted-foreground">
            <Search className="h-5 w-5" />
          </div>
          <p className="text-base font-bold text-foreground">No issues found</p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try a different keyword, street name, category, or clear your
            filters.
          </p>
          {hasAnyFilter && (
            <button
              type="button"
              onClick={handleClearAll}
              className="mt-4 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/25 bg-accent px-4 py-2 text-xs font-semibold text-primary transition-colors hover:bg-primary hover:text-white"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Clear search &amp; filters
            </button>
          )}
        </div>
      ) : (
        filtered.map((issue) => (
          <IssuePostCard
            key={issue.id}
            issue={issue}
            onToggleAffected={toggleAffected}
            onToggleBookmark={toggleBookmark}
            onToggleFollow={toggleFollow}
            onShare={incrementShare}
            onAddComment={addComment}
            onOpenDetails={openIssueDetails}
          />
        ))
      )}

      {/* Mobile & Tablet Civic Digest */}
      <div className="border-t border-border bg-background p-4 lg:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}
