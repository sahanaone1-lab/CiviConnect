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
    searchQuery,
    setSearchQuery,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const [isFiltersOpen, setIsFiltersOpen] = useState(false)
  const [category, setCategory] = useState<'All' | IssueCategory>('All')
  const [priority, setPriority] = useState<'all' | IssuePriority>('all')
  const [sortBy, setSortBy] = useState<'affected' | 'newest'>('affected')

  const activeFilterCount =
    (searchQuery.trim() ? 1 : 0) +
    (category !== 'All' ? 1 : 0) +
    (priority !== 'all' ? 1 : 0) +
    (sortBy !== 'affected' ? 1 : 0)

  function handleResetFilters() {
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
        item.title.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q) ||
        item.locality.toLowerCase().includes(q) ||
        item.ward.toLowerCase().includes(q) ||
        item.category.toLowerCase().includes(q) ||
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
      {/* Compact Sticky Header (Minimized by Default) */}
      <div className="sticky top-14 z-20 border-b border-border bg-card/95 backdrop-blur-md md:top-0">
        <div className="flex items-center justify-between gap-3 px-4 py-3 sm:px-5">
          <div className="min-w-0">
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              Explore Issues
            </h1>
            <p className="text-xs text-muted-foreground">
              {filtered.length} civic {filtered.length === 1 ? 'issue' : 'issues'} shown
            </p>
          </div>

          <button
            type="button"
            onClick={() => setIsFiltersOpen((prev) => !prev)}
            aria-expanded={isFiltersOpen}
            className={cn(
              'inline-flex cursor-pointer items-center gap-2 rounded-full border px-3.5 py-1.5 text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
              isFiltersOpen || activeFilterCount > 0
                ? 'border-primary bg-accent text-primary'
                : 'border-border bg-card text-slate-700 hover:bg-muted',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Filters</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-primary px-1 text-[10px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>
        </div>

        {/* Collapsible Filter Panel */}
        {isFiltersOpen && (
          <div className="space-y-3.5 border-t border-border bg-slate-50/85 px-4 py-4 sm:px-5">
            {/* Search Bar (ONLY inside Explore Issues) */}
            <div className="relative flex items-center">
              <Search
                className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
                aria-hidden="true"
              />
              <input
                type="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search title, street, ward, locality, or category..."
                aria-label="Search civic issues"
                className="h-10 w-full rounded-full border border-border bg-card pl-10 pr-9 text-sm text-foreground placeholder:text-muted-foreground transition-colors focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  aria-label="Clear search"
                  className="absolute right-2.5 inline-flex h-6 w-6 cursor-pointer items-center justify-center rounded-full text-muted-foreground hover:bg-muted hover:text-slate-900"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              )}
            </div>

            {/* Category Filters */}
            <div className="space-y-1.5">
              <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                Category
              </p>
              <div className="flex flex-wrap gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setCategory(cat)}
                    className={cn(
                      'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                      category === cat
                        ? 'border-primary bg-primary text-white'
                        : 'border-border bg-card text-slate-600 hover:bg-muted',
                    )}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Priority & Sort Row */}
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Priority
                </p>
                <div className="flex flex-wrap gap-1.5">
                  {PRIORITIES.map((p) => (
                    <button
                      key={p}
                      type="button"
                      onClick={() => setPriority(p)}
                      className={cn(
                        'cursor-pointer rounded-full border px-2.5 py-1 text-xs font-medium capitalize transition-colors',
                        priority === p
                          ? 'border-teal-600 bg-teal-600 text-white'
                          : 'border-border bg-card text-slate-600 hover:bg-muted',
                      )}
                    >
                      {p}
                    </button>
                  ))}
                </div>
              </div>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
                  Sort by
                </p>
                <div className="inline-flex rounded-full border border-border bg-card p-0.5 text-xs font-medium">
                  <button
                    type="button"
                    onClick={() => setSortBy('affected')}
                    className={cn(
                      'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 transition-colors',
                      sortBy === 'affected'
                        ? 'bg-accent font-semibold text-primary'
                        : 'text-muted-foreground hover:text-slate-900',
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
                        : 'text-muted-foreground hover:text-slate-900',
                    )}
                  >
                    Newest
                  </button>
                </div>
              </div>
            </div>

            {/* Reset Footer */}
            <div className="flex items-center justify-between border-t border-border/70 pt-2.5 text-xs">
              <button
                type="button"
                onClick={handleResetFilters}
                disabled={activeFilterCount === 0}
                className="inline-flex cursor-pointer items-center gap-1.5 font-semibold text-primary hover:underline disabled:cursor-not-allowed disabled:opacity-40"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Clear filters
              </button>
              <button
                type="button"
                onClick={() => setIsFiltersOpen(false)}
                className="cursor-pointer font-semibold text-slate-600 hover:text-slate-900"
              >
                Done
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Results Feed */}
      {filtered.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No matching civic issues
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Try clearing your search or switching category/priority filters.
          </p>
          {activeFilterCount > 0 && (
            <button
              type="button"
              onClick={handleResetFilters}
              className="mt-3 inline-flex cursor-pointer items-center gap-1.5 rounded-full border border-primary/25 bg-accent px-4 py-1.5 text-xs font-semibold text-primary hover:bg-primary hover:text-white transition-colors"
            >
              <RotateCcw className="h-3.5 w-3.5" />
              Reset all filters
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
