import { useMemo, useState } from 'react'
import { CalendarDays, MapPin, ShieldCheck } from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { cn } from '@/utils/cn'

type ProfileTab = 'reports' | 'affected' | 'following'

export function ProfilePage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
  } = useCivicFeed()

  const [tab, setTab] = useState<ProfileTab>('reports')

  const displayed = useMemo(() => {
    if (tab === 'affected') return issues.filter((i) => i.isAffectedByMe)
    if (tab === 'following') return issues.filter((i) => i.isFollowing)
    return issues.filter((i) => i.isMine)
  }, [issues, tab])

  const myCount = issues.filter((i) => i.isMine).length
  const affectedCount = issues.filter((i) => i.isAffectedByMe).length
  const followingCount = issues.filter((i) => i.isFollowing).length

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <div className="h-32 w-full bg-gradient-to-r from-civic-navy via-primary to-teal-600 sm:h-40" />

      {/* Identity Section */}
      <div className="border-b border-border bg-card px-4 pb-0 sm:px-5">
        <div className="-mt-12 flex items-end justify-between gap-3">
          <UserAvatar
            name="Aarav Mehta"
            size="lg"
            className="h-20 w-20 text-2xl ring-4 ring-card sm:h-24 sm:w-24"
          />
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-emerald-200 bg-emerald-50 px-3 py-1 text-xs font-semibold text-emerald-700">
            <ShieldCheck className="h-3.5 w-3.5" />
            Demo Citizen Profile
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-slate-900">
              Aarav Mehta
            </h1>
            <p className="text-sm text-muted-foreground">@aarav_w12</p>
          </div>

          <p className="max-w-lg text-sm leading-relaxed text-slate-700">
            Active neighborhood resident reporting street safety, sanitation, and
            water infrastructure issues across Ward 12.
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-teal-600" />
              Ward 12 · Indiranagar
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              Member preview (no real data)
            </span>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-xs">
            <span>
              <strong className="font-bold text-slate-900">{myCount}</strong>{' '}
              <span className="text-muted-foreground">Reports</span>
            </span>
            <span>
              <strong className="font-bold text-slate-900">{affectedCount}</strong>{' '}
              <span className="text-muted-foreground">Affected</span>
            </span>
            <span>
              <strong className="font-bold text-slate-900">{followingCount}</strong>{' '}
              <span className="text-muted-foreground">Following</span>
            </span>
          </div>
        </div>

        {/* X.com-style Profile Tabs */}
        <div className="mt-4 grid grid-cols-3">
          {(
            [
              { key: 'reports', label: 'My Reports' },
              { key: 'affected', label: 'Affected By' },
              { key: 'following', label: 'Following' },
            ] as const
          ).map((item) => (
            <button
              key={item.key}
              type="button"
              onClick={() => setTab(item.key)}
              className={cn(
                'relative cursor-pointer py-3 text-center text-sm transition-colors hover:bg-muted/60',
                tab === item.key
                  ? 'font-bold text-slate-950'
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

      {/* Filtered Posts */}
      {displayed.length === 0 ? (
        <div className="px-6 py-16 text-center text-sm text-muted-foreground">
          No civic issues in this tab yet.
        </div>
      ) : (
        displayed.map((issue) => (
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
