import { useMemo, useState } from 'react'
import { Flame, Search } from 'lucide-react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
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

  const [category, setCategory] = useState<'All' | IssueCategory>('All')
  const [priority, setPriority] = useState<'all' | IssuePriority>('all')
  const [sortBy, setSortBy] = useState<'affected' | 'newest'>('affected')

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
        item.category.toLowerCase().includes(q)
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
      {/* Sticky Discovery Header */}
      <div className="sticky top-14 z-20 space-y-3 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <div className="flex items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
              Explore Issues
            </h1>
            <p className="text-xs text-muted-foreground">
              Discover and support civic issues reported across the city.
            </p>
          </div>
          <div className="inline-flex rounded-full border border-border bg-muted/60 p-0.5 text-xs font-medium">
            <button
              type="button"
              onClick={() => setSortBy('affected')}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full px-3 py-1 transition-colors',
                sortBy === 'affected'
                  ? 'bg-card font-semibold text-primary shadow-xs'
                  : 'text-muted-foreground',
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
                  ? 'bg-card font-semibold text-primary shadow-xs'
                  : 'text-muted-foreground',
              )}
            >
              Newest
            </button>
          </div>
        </div>

        {/* Search Input */}
        <div className="relative flex items-center">
          <Search
            className="pointer-events-none absolute left-3.5 h-4 w-4 text-muted-foreground"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search by street, ward, keyword, or category..."
            className="h-10 w-full rounded-full border border-border bg-slate-100/80 pl-10 pr-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:bg-card focus:outline-none"
          />
        </div>

        {/* Category Pills */}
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

        {/* Priority Filter */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="mr-1 font-medium text-muted-foreground">Priority:</span>
          {PRIORITIES.map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPriority(p)}
              className={cn(
                'cursor-pointer rounded-full px-2.5 py-0.5 font-medium capitalize transition-colors',
                priority === p
                  ? 'bg-teal-600 text-white'
                  : 'bg-muted text-slate-600 hover:bg-slate-200/80',
              )}
            >
              {p}
            </button>
          ))}
        </div>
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
    </div>
  )
}
