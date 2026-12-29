import {
  ArrowLeft,
  CalendarDays,
  MapPin,
  UserCheck,
  UserPlus,
} from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { UserAvatar } from '@/components/common/UserAvatar'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'

export function UserProfilePage() {
  const { handle = '' } = useParams()
  const navigate = useNavigate()
  const {
    accounts,
    issues,
    followingHandles,
    toggleFollowUser,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
    openIssueDetails,
    me,
  } = useCivicFeed()

  const cleanHandle = handle.replace(/^@/, '')
  const account = accounts.find((a) => a.handle === cleanHandle)

  if (!account) {
    return (
      <div className="px-6 py-20 text-center">
        <h1 className="text-lg font-bold text-foreground">Citizen not found</h1>
        <p className="mt-1 text-sm text-muted-foreground">
          The profile @{cleanHandle} does not exist.
        </p>
        <Button asChild size="sm" className="mt-4 rounded-full">
          <Link to="/profile">Back to my profile</Link>
        </Button>
      </div>
    )
  }

  const isMe = account.handle === me.handle
  const isFollowingAccount = followingHandles.includes(account.handle)
  const userIssues = issues.filter(
    (item) => item.authorHandle.replace(/^@/, '') === account.handle,
  )

  return (
    <div className="flex flex-col">
      <div className="sticky top-14 z-20 flex items-center gap-3 border-b border-border bg-card/95 px-4 py-3 backdrop-blur-md sm:px-5 md:top-0">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          onClick={() => navigate(-1)}
          aria-label="Go back"
          className="h-9 w-9 rounded-full"
        >
          <ArrowLeft className="h-4 w-4" />
        </Button>
        <div className="min-w-0">
          <h1 className="truncate text-base font-extrabold text-foreground">
            {account.name}
          </h1>
          <p className="text-xs text-muted-foreground">
            {userIssues.length} {userIssues.length === 1 ? 'report' : 'reports'}
          </p>
        </div>
      </div>

      <div className="h-24 w-full profile-cover sm:h-32" />

      <div className="border-b border-border bg-card px-4 pb-5 sm:px-5">
        <div className="-mt-10 flex items-end justify-between gap-3">
          <UserAvatar
            src={account.avatar}
            name={account.name}
            size="lg"
            className="h-20 w-20 text-2xl ring-4 ring-card"
          />

          {isMe ? (
            <Button
              asChild
              variant="outline"
              size="sm"
              className="mb-1 rounded-full"
            >
              <Link to="/profile">Open my profile</Link>
            </Button>
          ) : (
            <Button
              type="button"
              variant={isFollowingAccount ? 'outline' : 'default'}
              size="sm"
              onClick={() => toggleFollowUser(account.handle)}
              className="mb-1 rounded-full"
            >
              {isFollowingAccount ? (
                <>
                  <UserCheck className="h-4 w-4" />
                  Following
                </>
              ) : (
                <>
                  <UserPlus className="h-4 w-4" />
                  Follow
                </>
              )}
            </Button>
          )}
        </div>

        <div className="mt-3 space-y-1.5">
          <div>
            <h2 className="text-xl font-extrabold text-foreground">
              {account.name}
            </h2>
            <p className="text-sm text-muted-foreground">
              @{account.handle}
              {account.demo ? ' · Demo' : ''} · {account.followers} followers ·{' '}
              {account.following} following
            </p>
          </div>
          <p className="max-w-lg text-sm leading-relaxed text-foreground">
            {account.bio}
          </p>
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {[...new Set([account.locality, account.city])]
                .filter(Boolean)
                .join(', ')}
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              {account.joinedLabel}
            </span>
          </div>
        </div>
      </div>

      <div className="border-b border-border bg-muted/75 px-4 py-2.5 text-xs font-bold uppercase tracking-wider text-muted-foreground sm:px-5">
        Reports by {account.name}
      </div>

      {userIssues.length === 0 ? (
        <div className="px-6 py-14 text-center text-sm text-muted-foreground">
          {account.name} has not published any public issue reports yet.
        </div>
      ) : (
        userIssues.map((issue) => (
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
