import {
  type ReactNode,
  type FormEvent,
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
  Send,
  Share2,
  ShieldCheck,
} from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { AffectedButton } from '@/components/feed/AffectedButton'
import { IssueImageGallery } from '@/components/feed/IssueImageGallery'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import { StatusPill } from '@/components/feed/StatusPill'
import { cn } from '@/utils/cn'
import type { CivicIssue } from '@/types/issue'

interface IssuePostCardProps {
  issue: CivicIssue
  /** Hide noisy category/department/priority/status pills on the clean homepage feed. */
  navigateOnCard?: boolean
  showMetadata?: boolean
  authorityActions?: ReactNode
  onToggleAffected: (id: string) => void
  onToggleBookmark: (id: string) => void
  onToggleFollow: (id: string) => void
  onShare: (id: string) => void
  onAddComment: (id: string, text: string) => Promise<boolean>
  onOpenDetails: (issue: CivicIssue) => void
}

export function IssuePostCard({
  issue,
  navigateOnCard = false,
  showMetadata = true,
  authorityActions,
  onToggleAffected,
  onToggleBookmark,
  onToggleFollow,
  onShare,
  onAddComment,
  onOpenDetails,
}: IssuePostCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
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
  const [commentText, setCommentText] = useState('')
  const [copied, setCopied] = useState(false)

  async function handleShare() {
    const url = window.location.origin + '/explore?issue=' + issue.ticketCode
    try {
      await navigator.clipboard.writeText(url)
      setCopied(true)
      window.setTimeout(() => setCopied(false), 2000)
      onShare(issue.id)
    } catch {
      window.prompt('Copy this issue link', url)
    }
  }
  async function handleCommentSubmit(e: FormEvent) {
    e.preventDefault()
    if (!commentText.trim()) return
    if (!(await onAddComment(issue.id, commentText.trim()))) return
    setCommentText('')
  }

  return (
    <article
      onClick={
        navigateOnCard
          ? (e) => {
              if (
                !(e.target as Element).closest(
                  'a,button,form,input,textarea,select,[role="button"]',
                ) &&
                !window.getSelection()?.toString()
              )
                onOpenDetails(issue)
            }
          : undefined
      }
      className={cn(
        'border-b border-border bg-card px-4 py-4 transition-colors hover:bg-muted/45 sm:px-5',
        navigateOnCard && 'cursor-pointer',
      )}
    >
      <div className="space-y-3">
        {/* A. Citizen Information */}
        <div className="flex items-start justify-between gap-2">
          <Link
            to={`/users/${issue.authorHandle.replace(/^@/, '')}`}
            className="flex min-w-0 items-center gap-2.5 rounded-lg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
          >
            <UserAvatar src={issue.avatar} name={issue.authorName} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 text-sm leading-tight">
                <span className="truncate font-bold text-foreground hover:text-primary">
                  {issue.authorName}
                </span>
                {authorityActions && (
                  <span className="text-xs text-muted-foreground">
                    @{issue.authorHandle}
                  </span>
                )}
                <span className="text-xs text-muted-foreground">·</span>
                <span
                  className={cn(
                    'text-xs text-muted-foreground',
                    !authorityActions && 'shrink-0',
                  )}
                >
                  {authorityActions
                    ? issue.updates[0].timestamp
                    : issue.timeAgo}
                  {issue.demo ? ' · Demo' : ''}
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin
                  className="h-3 w-3 shrink-0 text-primary"
                  aria-hidden="true"
                />
                <span className="truncate">{issue.locality}</span>
              </p>
            </div>
          </Link>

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

        {/* B. Issue Title (Open details) */}
        <button
          type="button"
          onClick={() => onOpenDetails(issue)}
          title={issue.title}
          className="block w-full min-w-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 rounded"
        >
          <h3 className="text-[17px] font-bold leading-snug tracking-tight text-foreground transition-colors hover:text-primary">
            {issue.title}
          </h3>
        </button>

        {/* C. Issue Image(s) (responsive grid or clean fallback) */}
        <IssueImageGallery
          className={
            authorityActions ? 'full-photo [&_img]:hover:scale-100' : undefined
          }
          images={issue.images}
          fallbackUrl={issue.imageUrl}
          fallbackAlt={issue.imageAlt ?? issue.title}
          categoryLabel={issue.category}
          onClick={() => onOpenDetails(issue)}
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
            {issue.updates.length > 0 && (
              <button
                type="button"
                onClick={() => onOpenDetails(issue)}
                className="cursor-pointer px-1 text-[11px] font-semibold text-primary hover:underline"
              >
                {issue.updates.length}{' '}
                {issue.updates.length === 1 ? 'update' : 'updates'}
              </button>
            )}
          </div>
        )}

        {authorityActions}

        {/* F. Post Interactions (Clean Single Horizontal Row) */}
        <div className="post-actions flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
          {/* 1. Primary Civic Action: "I'm affected too" */}
          <AffectedButton
            count={issue.affectedCount}
            isAffected={issue.isAffectedByMe}
            onToggle={() => onToggleAffected(issue.id)}
          />

          {/* 2. Comment · 3. Share · 4. Bookmark */}
          <div className="flex shrink-0 items-center gap-0.5 sm:gap-1">
            <button
              type="button"
              onClick={() => setShowComments((prev) => !prev)}
              aria-expanded={showComments}
              aria-label={`Comments (${issue.comments.length})`}
              title="Comment"
              className={cn(
                'inline-flex cursor-pointer items-center gap-1 rounded-full px-2.5 py-1.5 text-xs font-medium transition-colors',
                showComments
                  ? 'bg-accent text-primary'
                  : 'text-muted-foreground hover:bg-muted hover:text-primary',
              )}
            >
              <MessageSquare className="h-4 w-4" aria-hidden="true" />
              <span className="tabular-nums">{issue.comments.length}</span>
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

        {/* Inline Expandable Comments */}
        {showComments && (
          <div className="space-y-3 rounded-xl border border-border bg-muted/75 p-3">
            {issue.comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No comments yet. Share an update or landmark detail below.
              </p>
            ) : (
              <div className="space-y-2.5">
                {issue.comments.map((comment) => (
                  <div key={comment.id} className="flex items-start gap-2.5">
                    <Link to={'/users/' + comment.authorHandle}>
                      <UserAvatar
                        src={comment.avatar}
                        name={comment.authorName}
                        size="sm"
                        className="h-7 w-7 text-[10px]"
                      />
                    </Link>
                    <div className="min-w-0 flex-1 rounded-xl bg-card px-3 py-2 text-xs shadow-[0_1px_1px_rgba(15,23,42,0.03)]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-foreground">
                          <Link to={'/users/' + comment.authorHandle}>
                            {comment.authorName}
                          </Link>
                        </span>
                        {comment.isAuthority && (
                          <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                            Municipal Team
                          </span>
                        )}
                        <span className="text-muted-foreground">
                          · {comment.timeAgo}
                        </span>
                      </div>
                      <p className="mt-1 leading-relaxed text-foreground">
                        {comment.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form
              onSubmit={handleCommentSubmit}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                maxLength={1500}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a helpful comment or local update..."
                className="min-w-0 h-9 flex-1 rounded-full border border-border bg-card px-3.5 text-xs text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              <button
                type="submit"
                disabled={!commentText.trim()}
                aria-label="Post comment"
                className="inline-flex h-9 w-9 shrink-0 cursor-pointer items-center justify-center rounded-full bg-primary text-white transition-colors hover:bg-primary/90 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <Send className="h-3.5 w-3.5" />
              </button>
            </form>
          </div>
        )}
      </div>
    </article>
  )
}
