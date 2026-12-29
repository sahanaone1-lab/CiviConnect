import { useMemo, useState } from 'react'
import { SlidersHorizontal, X } from 'lucide-react'
import { IssueComposer } from '@/components/feed/IssueComposer'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'
import type { IssueCategory } from '@/types/issue'

type FeedTab = 'for_you' | 'following'

const QUICK_CATEGORIES: Array<'All' | IssueCategory> = [
  'All',
  'Roads & Potholes',
  'Garbage & Sanitation',
  'Water Leakage',
  'Streetlights',
  'Drainage & Waterlogging',
]

export function DashboardPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    addIssue,
    openIssueDetails,
  } = useCivicFeed()

  const [activeTab, setActiveTab] = useState<FeedTab>('for_you')
  const [selectedCategory, setSelectedCategory] = useState<'All' | IssueCategory>('All')
  const [showFilters, setShowFilters] = useState(false)

  const filteredIssues = useMemo(() => {
    return issues.filter((issue) => {
      const matchesTab =
        activeTab === 'for_you'
          ? issue.feedBucket === 'for_you' || issue.feedBucket === 'both' || issue.isMine
          : issue.isFollowing || issue.feedBucket === 'following' || issue.feedBucket === 'both'

      const matchesCategory =
        selectedCategory === 'All' || issue.category === selectedCategory

      return matchesTab && matchesCategory
    })
  }, [issues, activeTab, selectedCategory])

  return (
    <div className="flex flex-col">
      {/* Sticky X.com-Style Feed Header with For You / Following Tabs */}
      <div className="sticky top-14 z-20 border-b border-border bg-card/90 backdrop-blur-md md:top-0">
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

        {/* Feed Tabs */}
        <div role="tablist" aria-label="Feed views" className="mt-2 grid grid-cols-2">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'for_you'}
            onClick={() => setActiveTab('for_you')}
            className={cn(
              'relative cursor-pointer py-3 text-center text-sm transition-colors hover:bg-muted/60',
              activeTab === 'for_you'
                ? 'font-bold text-slate-950'
                : 'font-medium text-muted-foreground',
            )}
          >
            For You
            {activeTab === 'for_you' && (
              <span className="absolute bottom-0 left-1/2 h-[3px] w-16 -translate-x-1/2 rounded-full bg-primary" />
            )}
          </button>

          <button
            type="button"
            role="tab"
            aria-selected={activeTab === 'following'}
            onClick={() => setActiveTab('following')}
            className={cn(
              'relative cursor-pointer py-3 text-center text-sm transition-colors hover:bg-muted/60',
              activeTab === 'following'
                ? 'font-bold text-slate-950'
                : 'font-medium text-muted-foreground',
            )}
          >
            Following
            {activeTab === 'following' && (
              <span className="absolute bottom-0 left-1/2 h-[3px] w-20 -translate-x-1/2 rounded-full bg-primary" />
            )}
          </button>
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

      {/* Inline Post Composer */}
      <IssueComposer onSubmitIssue={addIssue} />

      {/* Civic Social Timeline */}
      {filteredIssues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No issues match this filter yet
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Switch tabs, reset your category filter, or report an issue above.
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

      {/* Mobile & Tablet Inline Civic Digest (replaces hidden Right Column) */}
      <div className="border-t border-border bg-background p-4 xl:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}
