import { Bookmark } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'

export function BookmarksPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const saved = issues.filter((item) => item.isBookmarked)

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 border-b border-border bg-card/90 px-4 py-3.5 backdrop-blur-md sm:px-5 md:top-0">
        <h1 className="text-lg font-extrabold tracking-tight text-slate-900">
          Bookmarks
        </h1>
        <p className="text-xs text-muted-foreground">
          {saved.length} saved civic {saved.length === 1 ? 'issue' : 'issues'} · Stored in demo state
        </p>
      </div>

      {saved.length === 0 ? (
        <div className="flex flex-col items-center justify-center gap-3 px-6 py-20 text-center">
          <div className="flex h-12 w-12 items-center justify-center rounded-full bg-accent text-primary">
            <Bookmark className="h-6 w-6" />
          </div>
          <div className="space-y-1">
            <p className="text-base font-bold text-slate-900">
              No saved issues yet
            </p>
            <p className="max-w-xs text-sm text-muted-foreground">
              Tap the bookmark icon on any civic issue post to keep track of it here.
            </p>
          </div>
          <Button asChild size="sm" className="mt-1 rounded-full">
            <Link to="/explore">Explore Issues</Link>
          </Button>
        </div>
      ) : (
        saved.map((issue) => (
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
