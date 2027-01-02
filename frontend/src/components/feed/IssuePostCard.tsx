import { Comments } from './Comments'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import {
  type ReactNode,
  useState,
  useRef,
  useLayoutEffect,
} from 'react'
import { Link } from 'react-router-dom'
import {
  BellPlus,
  BellRing,
  Bookmark,
  Check,
  MapPin,
  MessageSquare,
  Share2,
  ShieldCheck,
  Trash2,
} from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { AffectedButton } from '@/components/feed/AffectedButton'
import { IssueImageGallery } from '@/components/feed/IssueImageGallery'
import { ComplaintProgress } from './ComplaintProgress'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import { StatusPill } from '@/components/feed/StatusPill'
import { cn } from '@/utils/cn'
import type { CivicIssue } from '@/types/issue'

interface IssuePostCardProps {
  issue: CivicIssue
  /** Hide noisy category/department/priority/status pills on the clean homepage feed. */
  showMetadata?: boolean
  showTicket?: boolean
  priority?: boolean
  authorityActions?: ReactNode
  onToggleAffected: (id: string, affected: boolean) => Promise<boolean>
  onToggleBookmark: (id: string) => void
  onToggleFollow: (id: string) => void
  onShare: (id: string) => void
  onOpenDetails?: (issue: CivicIssue) => void
}

export function IssuePostCard({
  issue,
  showMetadata = true,
  showTicket = false,
  priority = false,
  authorityActions,
  onToggleAffected,
  onToggleBookmark,
  onToggleFollow,
  onShare,
  onOpenDetails,
}: IssuePostCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const { staff, deleteReport } = useCivicFeed()
  const [confirmDelete, askDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const canDelete = issue.isMine && !staff
  const description = useRef<HTMLParagraphElement>(null)
  const [clipped, setClipped] = useState(false)
  useLayoutEffect(() => {
    const el = description.current
    if (!el || isExpanded) return
    const observer = new ResizeObserver(() =>
      setClipped(el.scrollHeight > el.clientHeight + 1),
    )
    observer.observe(el)
    return () => observer.disconnect()
  }, [isExpanded, issue.description])
  const [showComments, setShowComments] = useState(false)
  const [copied, setCopied] = useState(false)
  const [shareLink, setShareLink] = useState('')

  const profile = '/users/' + issue.authorHandle.replace(/^@/, '')
  const posted = new Date(issue.createdAtMs)
  const openAuthorityDetails =
    authorityActions && onOpenDetails ? () => onOpenDetails(issue) : undefined

  async function handleShare() {
    const url = window.location.origin + '/explore?issue=' + issue.ticketCode
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      onShare(issue.id)
    } catch {
      setShareLink((current) => (current ? '' : url))
    }
  }
  return (
    <article
      id={'post-' + issue.id}
      className="scroll-mt-20 border-b border-border bg-card px-4 py-4 transition-colors hover:bg-muted/45 sm:px-5 [overflow-wrap:anywhere]"
    >
      <div className="space-y-3">
        {/* A. Citizen Information */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-start gap-2.5">
            <Link to={profile} aria-label={issue.authorName}>
              <UserAvatar
                src={issue.avatar}
                name={issue.authorName}
                size="md"
              />
            </Link>
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 text-sm leading-tight">
                <Link
                  to={profile}
                  className="font-bold text-foreground hover:text-primary"
                >
                  {issue.authorName}
                </Link>
                {authorityActions && (
                  <span className="text-xs text-muted-foreground">
                    @{issue.authorHandle}
                  </span>
                )}
                <time
                  dateTime={posted.toISOString()}
                  className="text-xs text-muted-foreground"
                >
                  {authorityActions
                    ? issue.updates[0].timestamp
                    : issue.timeAgo +
                      ' · ' +
                      posted.toLocaleDateString('en-IN', {
                        day: 'numeric',
                        month: 'short',
                        year: 'numeric',
                        timeZone: 'Asia/Kolkata',
                      })}
                  {issue.demo ? ' · Demo' : ''}
                </time>
              </div>
              <p className="mt-0.5 flex items-start gap-1 text-xs text-muted-foreground">
                <MapPin
                  className="h-3 w-3 shrink-0 text-primary"
                  aria-hidden="true"
                />
                {issue.locality}
              </p>
            </div>
          </div>

          {canDelete && (
            <button
              type="button"
              aria-label="Delete complaint"
              title="Delete complaint"
              aria-expanded={confirmDelete}
              disabled={deleting}
              onClick={() => askDelete(!confirmDelete)}
              className="ml-auto shrink-0 rounded-full p-2 text-muted-foreground hover:bg-red-50 hover:text-red-700"
            >
              <Trash2 size={16} />
            </button>
          )}
          <button
            type="button"
            onClick={() => onToggleFollow(issue.id)}
            aria-pressed={issue.isFollowing}
            title={
              issue.isFollowing ? 'Following updates' : 'Follow issue updates'
            }
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              issue.isFollowing
                ? 'border-primary/25 bg-accent text-primary'
                : 'border-border bg-card text-muted-foreground hover:bg-muted hover:text-primary',
            )}
          >
            {issue.isFollowing ? (
              <BellRing className="h-3 w-3" aria-hidden="true" />
            ) : (
              <BellPlus className="h-3 w-3" aria-hidden="true" />
            )}
            <span className="hidden sm:inline">
              {issue.isFollowing ? 'Following' : 'Follow'}
            </span>
          </button>
        </div>

        {canDelete && confirmDelete && (
          <div className="rounded-lg border border-red-200 p-3 text-sm" role="group" aria-label="Confirm deletion">
            <p>Delete {issue.ticketCode}? This removes the complaint from the feed and municipal queues. You cannot undo this here.</p>
            <div className="mt-2 flex justify-end gap-4 font-semibold">
              <button type="button" disabled={deleting} onClick={() => askDelete(false)}>Cancel</button>
              <button
                type="button"
                disabled={deleting}
                className="rounded-full bg-red-700 px-3 py-1.5 text-white"
                onClick={async () => {
                  setDeleting(true)
                  if (await deleteReport(issue.id)) askDelete(false)
                  setDeleting(false)
                }}
              >
                {deleting ? 'Deleting…' : 'Confirm delete'}
              </button>
            </div>
          </div>
        )}
        <h3 className="text-[17px] font-bold leading-snug tracking-tight text-foreground">
          {openAuthorityDetails ? (
            <button
              type="button"
              onClick={openAuthorityDetails}
              className="cursor-pointer text-left hover:text-primary"
            >
              {issue.title}
            </button>
          ) : (
            issue.title
          )}
        </h3>

        {/* C. Issue Image(s) (responsive grid or clean fallback) */}
        <IssueImageGallery
          className={
            authorityActions ? 'full-photo [&_img]:hover:scale-100' : undefined
          }
          priority={priority}
          images={issue.images}
          fallbackUrl={issue.imageUrl}
          fallbackThumbnailUrl={issue.thumbnailUrl}
          fallbackAlt={issue.imageAlt ?? issue.title}
          categoryLabel={issue.category}
          onClick={openAuthorityDetails}
        />

        {/* D. Issue Description (Expandable text) */}
        <div className="space-y-1">
          <p
            ref={description}
            className={cn(
              'whitespace-pre-wrap text-sm leading-relaxed text-foreground',
              !isExpanded && 'line-clamp-1',
            )}
          >
            {issue.description}
          </p>
          {(clipped || isExpanded) && (
            <button
              type="button"
              aria-expanded={isExpanded}
              onClick={() => setIsExpanded((open) => !open)}
              className="cursor-pointer text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              {isExpanded ? 'Read Less' : 'Read More'}
            </button>
          )}
        </div>

        {/* E. Issue Metadata (shown on Explore / detail views; omitted on clean Homepage) */}
        {showMetadata && (
          <div className="flex flex-wrap items-center gap-1.5 text-xs">
            {showTicket && (
              <span className="font-mono text-muted-foreground">{issue.ticketCode}</span>
            )}
            <span className="rounded-full bg-muted px-2.5 py-0.5 font-medium text-foreground">
              {issue.category}
            </span>
            <span className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-[11px] font-medium text-muted-foreground">
              <ShieldCheck
                className="h-3 w-3 text-primary"
                aria-hidden="true"
              />
              {issue.department}
            </span>
            <PriorityBadge priority={issue.priority} />
            <StatusPill status={issue.status} />
          </div>
        )}

        {authorityActions ?? <ComplaintProgress issue={issue} />}

        {/* F. Post Interactions (Clean Single Horizontal Row) */}
        <div className="post-actions flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          {/* 1. Primary Civic Action: "I'm affected too" */}
          <AffectedButton
            count={issue.affectedCount}
            isAffected={issue.isAffectedByMe}
            onToggle={(affected) => onToggleAffected(issue.id, affected)}
          />

          {/* 2. Comment · 3. Share · 4. Bookmark */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => setShowComments((prev) => !prev)}
              aria-expanded={showComments}
              aria-label={`Comments (${issue.comments.filter(c=>!c.deleted).length})`}
              title="Comment"
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                showComments
                  ? 'bg-accent text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-primary',
              )}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{issue.comments.filter(c=>!c.deleted).length}</span>
            </button>

            <button
              type="button"
              onClick={handleShare}
              aria-label="Share issue"
              title={copied ? 'Link copied' : 'Share issue'}
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                copied
                  ? 'bg-muted text-foreground'
                  : 'text-muted-foreground hover:bg-muted hover:text-primary',
              )}
            >
              {copied ? (
                <Check className="h-4 w-4" aria-hidden="true" />
              ) : (
                <Share2 className="h-4 w-4" aria-hidden="true" />
              )}
              <span className="hidden sm:inline tabular-nums">
                {copied ? 'Copied' : issue.shareCount}
              </span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(issue.id)}
              aria-pressed={issue.isBookmarked}
              aria-label={
                issue.isBookmarked ? 'Remove bookmark' : 'Bookmark issue'
              }
              title={issue.isBookmarked ? 'Bookmarked' : 'Bookmark'}
              className={cn(
                'inline-flex cursor-pointer items-center justify-center rounded-full p-1.5 transition-colors',
                issue.isBookmarked
                  ? 'bg-muted text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-primary',
              )}
            >
              <Bookmark
                className={cn('h-4 w-4', issue.isBookmarked && 'fill-primary')}
                aria-hidden="true"
              />
            </button>
          </div>
        </div>

        {shareLink && (
          <input
            aria-label="Copy this issue link"
            readOnly
            value={shareLink}
            onFocus={(e) => e.target.select()}
            className="w-full rounded-lg border p-2 text-sm"
          />
        )}
        {/* Inline Expandable Comments */}
        {showComments && <Comments issue={issue} />}
      </div>
    </article>
  )
}
