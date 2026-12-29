import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { BrandLogo } from '@/components/layout/BrandLogo'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { useCivicFeed } from '@/hooks/useCivicFeed'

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

  return (
    <div className="flex flex-col">
      {/* Clean Desktop Header – Civic Connect Branding Only (Mobile shows it in top bar) */}
      <header className="sticky top-0 z-20 hidden h-16 items-center border-b border-border bg-card/95 px-5 backdrop-blur-md md:flex">
        <BrandLogo to="/dashboard" showSubtitle={false} />
      </header>

      {/* Clean Single-Column Community Feed */}
      {issues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-slate-900">
            No civic updates available right now
          </p>
        </div>
      ) : (
        <div>
          {issues.map((issue) => (
            <IssuePostCard
              key={issue.id}
              issue={issue}
              showMetadata={false}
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
