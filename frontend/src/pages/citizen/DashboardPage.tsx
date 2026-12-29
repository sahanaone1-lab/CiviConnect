import { useMemo, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import type { IssueCategory } from '@/types/issue'

const QUICK_CATEGORIES: Array<'All' | IssueCategory> = [
  'All',
  'Roads & Potholes',
  'Garbage & Sanitation',
  'Water Leakage',
  'Streetlights',
  'Drainage & Waterlogging',
  'Footpaths & Parks',
]

export function DashboardPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const [selectedCategory, setSelectedCategory] = useState<'All' | IssueCategory>('All')
  const [showFilters, setShowFilters] = useState(false)

  const filteredIssues = useMemo(() => {
    return issues.filter(
      (issue) => selectedCategory === 'All' || issue.category === selectedCategory,
    )
  }, [issues, selectedCategory])

  return (
    <div className="flex flex-col">
      {/* Sticky Feed Header – For You Only (Following tab & top composer removed) */}
      <div className="sticky top-14 z-20 border-b border-border bg-card/95 backdrop-blur-md md:top-0">
        <div className="flex items-center justify-between px-4 pt-3 sm:px-5">
          <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
            Home
          </h1>
          <button
            type="button"
            onClick={() => setShowFilters((v) => !v)}
            aria-expanded={showFilters}
            className={cn(
              'inline-flex cursor-pointer items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-semibold transition-colors',
              showFilters || selectedCategory !== 'All'
                ? 'bg-accent text-primary'
                : 'text-slate-600 hover:bg-muted',
            )}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span>Filter</span>
          </button>
        </div>

        {/* Single "For You" Tab */}
        <div className="mt-1 flex items-center px-4 sm:px-5">
          <div className="relative py-2.5 text-sm font-bold text-slate-950">
            For You
            <span className="absolute bottom-0 left-0 right-0 h-[3px] rounded-full bg-primary" />
          </div>
        </div>

        {/* Collapsible Category Chips */}
        {showFilters && (
          <div className="flex flex-wrap items-center gap-1.5 border-t border-border/70 px-4 py-2.5 sm:px-5">
            {QUICK_CATEGORIES.map((category) => (
              <button
                key={category}
                type="button"
                onClick={() => setSelectedCategory(category)}
                className={cn(
                  'cursor-pointer rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                  selectedCategory === category
                    ? 'border-primary bg-primary text-white'
                    : 'border-border bg-card text-slate-600 hover:bg-muted',
                )}
              >
                {category}
              </button>
            ))}
            {selectedCategory !== 'All' && (
              <button
                type="button"
                onClick={() => setSelectedCategory('All')}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full px-2 py-1 text-xs font-medium text-muted-foreground hover:text-slate-900"
              >
                <X className="h-3 w-3" />
                Reset
              </button>
            )}
          </div>
        )}
      </div>

      {/* For You Social Feed */}
      {filteredIssues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No issues found in this category
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Reset the filter to view all civic updates across the city.
          </p>
        </div>
      ) : (
        <div>
          {filteredIssues.map((issue) => (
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
          ))}
        </div>
      )}

      {/* Mobile & Tablet Inline Civic Digest */}
      <div className="border-t border-border bg-background p-4 lg:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}
