import {
  CalendarDays,
  ChevronRight,
  Hand,
  MapPin,
  ShieldCheck,
  UserCheck,
  UserMinus,
  Users,
} from 'lucide-react'
import { Link, NavLink } from 'react-router-dom'
import { UserAvatar } from '@/components/common/UserAvatar'
import { IssueImageGallery } from '@/components/feed/IssueImageGallery'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import { StatusPill } from '@/components/feed/StatusPill'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'

import { cn } from '@/utils/cn'

export type ProfileSection = 'reports' | 'affected' | 'following'

interface ProfilePageProps {
  section?: ProfileSection
}

export function ProfilePage({ section = 'reports' }: ProfilePageProps) {
  const {
    issues,
    accounts,
    followingHandles,
    affectedByUsers,
    toggleFollowUser,
    openIssueDetails,
    me,
  } = useCivicFeed()

  const myReports = issues.filter((item) => item.isMine)
  const followedAccounts = accounts.filter((acc) =>
    followingHandles.includes(acc.handle),
  )

  return (
    <div className="flex flex-col">
      {/* Banner */}
      <div className="h-28 w-full profile-cover sm:h-36" />

      {/* Identity Header */}
      <div className="border-b border-border bg-card px-4 pb-0 sm:px-5">
        <div className="-mt-11 flex items-end justify-between gap-3 sm:-mt-12">
          <Link to={`/users/${me.handle}`}>
            <UserAvatar
              src={me.avatar}
              name={me.name}
              size="lg"
              className="h-20 w-20 text-2xl ring-4 ring-card sm:h-24 sm:w-24"
            />
          </Link>
          <span className="mb-2 inline-flex items-center gap-1.5 rounded-full border border-border bg-muted px-3 py-1 text-xs font-semibold text-foreground">
            <ShieldCheck className="h-3.5 w-3.5" />
            {me.demo ? 'Demo profile' : 'Citizen Profile'}
          </span>
        </div>

        <div className="mt-3 space-y-1.5">
          <div>
            <h1 className="text-xl font-extrabold tracking-tight text-foreground">
              {me.name}
            </h1>
            <p className="text-sm text-muted-foreground">
              <Link to={`/users/${me.handle}`}>@{me.handle}</Link>
            </p>
          </div>

          <p className="max-w-lg text-sm leading-relaxed text-foreground">
            {me.bio}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 pt-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {me.city && me.locality !== me.city
                ? me.locality + ', ' + me.city
                : me.locality || <Link to="/settings">Set neighbourhood</Link>}
            </span>
            <span className="inline-flex items-center gap-1">
              <CalendarDays className="h-3.5 w-3.5" />
              {me.joinedLabel}
            </span>
          </div>

          <div className="flex flex-wrap gap-4 pt-2 text-xs">
            <Link to="/profile" className="hover:underline">
              <strong className="font-bold text-foreground">
                {myReports.length}
              </strong>{' '}
              <span className="text-muted-foreground">Reports</span>
            </Link>
            <Link to="/profile/affected" className="hover:underline">
              <strong className="font-bold text-foreground">
                {affectedByUsers.length}
              </strong>{' '}
              <span className="text-muted-foreground">Affected By</span>
            </Link>
            <span>
              <strong>{me.followers}</strong> Followers
            </span>
            <Link to="/profile/following" className="hover:underline">
              <strong className="font-bold text-foreground">
                {followedAccounts.length}
              </strong>{' '}
              <span className="text-muted-foreground">Following</span>
            </Link>
          </div>
        </div>

        {/* Distinct Routed Section Tabs */}
        <nav
          aria-label="Profile sections"
          className="mt-4 grid grid-cols-3 border-t border-border/50"
        >
          {(
            [
              {
                to: '/profile',
                key: 'reports',
                label: 'My Reports',
                end: true,
              },
              {
                to: '/profile/affected',
                key: 'affected',
                label: 'Affected By',
                end: false,
              },
              {
                to: '/profile/following',
                key: 'following',
                label: 'Following',
                end: false,
              },
            ] as const
          ).map((tab) => {
            const active = section === tab.key
            return (
              <NavLink
                key={tab.key}
                to={tab.to}
                end={tab.end}
                className={cn(
                  'relative py-3 text-center text-xs transition-colors hover:bg-muted/60 sm:text-sm',
                  active
                    ? 'font-bold text-foreground'
                    : 'font-medium text-muted-foreground',
                )}
              >
                {tab.label}
                {active && (
                  <span className="absolute bottom-0 left-1/2 h-[3px] w-14 -translate-x-1/2 rounded-full bg-primary sm:w-20" />
                )}
              </NavLink>
            )
          })}
        </nav>
      </div>

      {/* SECTION A: My Reports (ONLY the logged-in user's own reports) */}
      {section === 'reports' && (
        <div className="divide-y divide-border">
          {myReports.length === 0 ? (
            <div className="px-6 py-16 text-center">
              <p className="text-sm font-semibold text-foreground">
                You haven&apos;t submitted any reports yet
              </p>
              <Button asChild size="sm" className="mt-3 rounded-full">
                <Link to="/report">Report an Issue</Link>
              </Button>
            </div>
          ) : (
            myReports.map((issue) => (
              <button
                key={issue.id}
                type="button"
                onClick={() => openIssueDetails(issue)}
                className="flex w-full cursor-pointer flex-col gap-3 bg-card px-4 py-4 text-left transition-colors hover:bg-muted/70 sm:flex-row sm:items-start sm:px-5"
              >
                <div className="w-full shrink-0 sm:w-44">
                  <IssueImageGallery
                    images={issue.images}
                    fallbackUrl={issue.imageUrl}
                    fallbackAlt={issue.title}
                    categoryLabel={issue.category}
                    compact
                  />
                </div>

                <div className="min-w-0 flex-1 space-y-2">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <StatusPill status={issue.status} />
                    <PriorityBadge priority={issue.priority} />
                    <span className="font-mono text-[11px] text-muted-foreground">
                      #{issue.ticketCode}
                    </span>
                  </div>

                  <h2 className="text-sm font-bold leading-snug text-foreground sm:text-[15px]">
                    {issue.title}
                  </h2>

                  <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground sm:text-sm">
                    {issue.description}
                  </p>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-0.5 text-xs text-muted-foreground">
                    <span className="inline-flex items-center gap-1 font-medium text-muted-foreground">
                      <MapPin className="h-3.5 w-3.5 text-primary" />
                      {issue.locality}
                    </span>
                    <span className="inline-flex items-center gap-0.5 font-semibold text-primary">
                      View details
                      <ChevronRight className="h-3.5 w-3.5" />
                    </span>
                  </div>
                </div>
              </button>
            ))
          )}
        </div>
      )}

      {/* SECTION B: Affected By (ONLY user accounts — NO issue photographs or report cards) */}
      {section === 'affected' && (
        <div className="divide-y divide-border bg-card">
          <div className="flex items-center gap-2 bg-muted/80 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
            <Hand className="h-3.5 w-3.5 text-primary" />
            <span>
              Citizens who marked &ldquo;I&apos;m affected too&rdquo; on your
              reported issues
            </span>
          </div>

          {affectedByUsers.length === 0 ? (
            <div className="px-6 py-16 text-center text-sm text-muted-foreground">
              No citizens have marked themselves affected by your reports yet.
            </div>
          ) : (
            affectedByUsers.map((entry) => {
              const account = accounts.find(
                (a) => a.handle === entry.userHandle,
              )
              if (!account) return null

              return (
                <Link
                  key={`${entry.userHandle}-${entry.issueId}`}
                  to={`/users/${account.handle}`}
                  className="flex items-center justify-between gap-3 px-4 py-3.5 transition-colors hover:bg-muted/80 sm:px-5"
                >
                  <div className="flex min-w-0 items-center gap-3">
                    <UserAvatar
                      src={account.avatar}
                      name={account.name}
                      size="md"
                    />
                    <div className="min-w-0">
                      <div className="flex flex-wrap items-center gap-x-1.5">
                        <p className="truncate text-sm font-bold text-foreground">
                          {account.name}
                        </p>
                        <span className="truncate text-xs text-muted-foreground">
                          @{account.handle}
                        </span>
                      </div>
                      <p className="mt-0.5 truncate text-xs text-muted-foreground">
                        Marked affected {entry.markedAgo} ·{' '}
                        <span className="font-mono text-[11px] text-muted-foreground">
                          #{entry.issueTicketCode}
                        </span>
                      </p>
                    </div>
                  </div>
                  <ChevronRight className="h-4 w-4 shrink-0 text-muted-foreground" />
                </Link>
              )
            })
          )}
        </div>
      )}

      {/* SECTION C: Following (ONLY followed user accounts — NO posts or issue photographs) */}
      {section === 'following' && (
        <div className="divide-y divide-border bg-card">
          <div className="flex items-center gap-2 bg-muted/80 px-4 py-2.5 text-xs text-muted-foreground sm:px-5">
            <Users className="h-3.5 w-3.5 text-primary" />
            <span>Citizen accounts you follow ({followedAccounts.length})</span>
          </div>

          {followedAccounts.length === 0 ? (
            <div className="flex flex-col items-center justify-center gap-2 px-6 py-16 text-center">
              <UserCheck className="h-8 w-8 text-muted-foreground/60" />
              <p className="text-sm font-semibold text-foreground">
                You aren&apos;t following any citizen accounts yet
              </p>
              <p className="max-w-xs text-xs text-muted-foreground">
                Visit citizen profiles from the Affected By list or community
                feed to follow them.
              </p>
            </div>
          ) : (
            followedAccounts.map((account) => (
              <div
                key={account.id}
                className="flex items-start justify-between gap-3 px-4 py-4 transition-colors hover:bg-muted/60 sm:px-5"
              >
                <Link
                  to={`/users/${account.handle}`}
                  className="flex min-w-0 flex-1 items-start gap-3"
                >
                  <UserAvatar
                    src={account.avatar}
                    name={account.name}
                    size="md"
                    className="mt-0.5"
                  />
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex flex-wrap items-center gap-x-1.5">
                      <p className="truncate text-sm font-bold text-foreground hover:text-primary">
                        {account.name}
                      </p>
                      <span className="truncate text-xs text-muted-foreground">
                        @{account.handle}
                      </span>
                    </div>
                    <p className="text-xs font-medium text-foreground">
                      {account.locality}
                    </p>
                    <p className="line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                      {account.bio}
                    </p>
                  </div>
                </Link>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => toggleFollowUser(account.handle)}
                  className="shrink-0 rounded-full text-xs text-foreground hover:border-border hover:bg-muted hover:text-foreground"
                >
                  <UserMinus className="h-3.5 w-3.5" />
                  Unfollow
                </Button>
              </div>
            ))
          )}
        </div>
      )}
    </div>
  )
}
