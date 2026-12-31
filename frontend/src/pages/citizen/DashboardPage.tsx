import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { Link, useNavigate } from 'react-router-dom'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { FeedEnd, useCivicFeed } from '@/hooks/useCivicFeed'

export function DashboardPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
  } = useCivicFeed()

  const navigate = useNavigate()
  return (
    <div className="flex flex-col">
      {/* Clean Desktop Header – Civic Connect Branding Only (Mobile shows it in top bar) */}
      <header className="sticky top-0 z-20 hidden h-16 items-center border-b border-border bg-card/95 px-5 backdrop-blur-md md:flex">
        <h1 className="font-bold text-xl">Home</h1>
      </header>

      {/* Clean Single-Column Community Feed */}
      {issues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-foreground">
            No reports yet. Be the first to share a local issue.
          </p>
          <Link to="/report" className="pill mt-5">
            Report an Issue
          </Link>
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
              navigateOnCard
              onOpenDetails={(item) =>
                navigate('/complaints/' + item.id, {
                  state: { fromHome: true },
                })
              }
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
