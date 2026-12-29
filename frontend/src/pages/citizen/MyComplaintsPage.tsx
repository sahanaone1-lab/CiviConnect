import { useMemo, useState } from 'react'
import { FilePlus2 } from 'lucide-react'
import { Link } from 'react-router-dom'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'

type StatusTab = 'all' | 'active' | 'resolved'

export function MyComplaintsPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const [tab, setTab] = useState<StatusTab>('all')

  const myIssues = useMemo(() => {
    const owned = issues.filter((item) => item.isMine)
    if (tab === 'active') return owned.filter((i) => i.status !== 'resolved')
    if (tab === 'resolved') return owned.filter((i) => i.status === 'resolved')
    return owned
  }, [issues, tab])

  const counts = useMemo(() => {
    const owned = issues.filter((i) => i.isMine)
    return {
      all: owned.length,
      active: owned.filter((i) => i.status !== 'resolved').length,
      resolved: owned.filter((i) => i.status === 'resolved').length,
    }
  }, [issues])

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 border-b border-border bg-card/90 backdrop-blur-md md:top-0">
        <div className="flex items-center justify-between gap-3 px-4 pt-3.5 sm:px-5">
          <div>
            <h1 className="text-lg font-extrabold tracking-tight text-foreground">
              My Complaints
            </h1>
            <p className="text-xs text-muted-foreground">
              Track issues you reported and follow department updates.
            </p>
          </div>
          <Button asChild size="sm" className="rounded-full">
            <Link to="/report">
              <FilePlus2 className="h-3.5 w-3.5" />
              New Report
            </Link>
          </Button>
        </div>

        <div className="mt-2 grid grid-cols-3">
          {(
            [
              { key: 'all', label: `All (${counts.all})` },
              { key: 'active', label: `Active (${counts.active})` },
              { key: 'resolved', label: `Resolved (${counts.resolved})` },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'relative cursor-pointer py-3 text-center text-sm transition-colors hover:bg-muted/60',
                tab === item.key
                  ? 'font-bold text-foreground'
                  : 'font-medium text-muted-foreground',
              )}
            >
              {item.label}
              {tab === item.key && (
                <span className="absolute bottom-0 left-1/2 h-[3px] w-16 -translate-x-1/2 rounded-full bg-primary" />
              )}
            </button>
          ))}
        </div>
      </div>

      {myIssues.length === 0 ? (
        <div className="px-6 py-16 text-center">
          <p className="text-sm font-semibold text-foreground">
            No complaints in this view
          </p>
          <p className="mt-1 text-xs text-muted-foreground">
            Report an issue from the Home composer or Report page to see it
            here.
          </p>
        </div>
      ) : (
        myIssues.map((issue) => (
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
