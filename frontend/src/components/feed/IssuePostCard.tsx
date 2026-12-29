import { type FormEvent, useState } from 'react'
import {
  BellPlus,
  BellRing,
  Bookmark,
  Check,
  ImageOff,
  MapPin,
  MessageSquare,
  Send,
  Share2,
  ShieldCheck,
} from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { AffectedButton } from '@/components/feed/AffectedButton'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import { StatusPill } from '@/components/feed/StatusPill'
import { cn } from '@/utils/cn'
import type { CivicIssue } from '@/types/issue'

interface IssuePostCardProps {
  issue: CivicIssue
  onToggleAffected: (id: string) => void
  onToggleBookmark: (id: string) => void
  onToggleFollow: (id: string) => void
  onShare: (id: string) => void
  onAddComment: (id: string, text: string) => void
  onOpenDetails: (issue: CivicIssue) => void
}

export function IssuePostCard({
  issue,
  onToggleAffected,
  onToggleBookmark,
  onToggleFollow,
  onShare,
  onAddComment,
  onOpenDetails,
}: IssuePostCardProps) {
  const [isExpanded, setIsExpanded] = useState(false)
  const [showComments, setShowComments] = useState(false)
  const [commentText, setCommentText] = useState('')
  const [copied, setCopied] = useState(false)

  function handleShare() {
    onShare(issue.id)
    if (navigator.clipboard) {
      navigator.clipboard
        .writeText(`${window.location.origin}/explore?issue=${issue.ticketCode}`)
        .catch(() => {})
    }
    setCopied(true)
    window.setTimeout(() => setCopied(false), 2000)
  }

  function handleCommentSubmit(e: FormEvent) {
    e.preventDefault()
    if (!commentText.trim()) return
    onAddComment(issue.id, commentText.trim())
    setCommentText('')
  }

  return (
    <article className="border-b border-border bg-card px-4 py-4 transition-colors hover:bg-slate-50/45 sm:px-5">
      <div className="space-y-3">
        {/* A. Citizen Information */}
        <div className="flex items-start justify-between gap-2">
          <div className="flex min-w-0 items-center gap-2.5">
            <UserAvatar name={issue.authorName} size="md" />
            <div className="min-w-0">
              <div className="flex flex-wrap items-center gap-x-1.5 text-sm leading-tight">
                <span className="truncate font-bold text-slate-900">
                  {issue.authorName}
                </span>
                <span className="truncate text-xs text-muted-foreground">
                  {issue.authorHandle}
                </span>
                <span className="text-xs text-muted-foreground">·</span>
                <span className="shrink-0 text-xs text-muted-foreground">
                  {issue.timeAgo}
                </span>
              </div>
              <p className="mt-0.5 flex items-center gap-1 truncate text-xs text-muted-foreground">
                <MapPin className="h-3 w-3 shrink-0 text-teal-600" aria-hidden="true" />
                <span className="truncate">
                  {issue.ward} · {issue.locality}
                </span>
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => onToggleFollow(issue.id)}
            aria-pressed={issue.isFollowing}
            title={issue.isFollowing ? 'Following updates' : 'Follow issue updates'}
            className={cn(
              'inline-flex shrink-0 cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[11px] font-semibold transition-colors',
              issue.isFollowing
                ? 'border-primary/25 bg-accent text-primary'
                : 'border-border bg-card text-slate-600 hover:bg-muted hover:text-primary',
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

        {/* B. Issue Title (Strictly Single Line with Truncation) */}
        <button
          type="button"
          onClick={() => onOpenDetails(issue)}
          title={issue.title}
          className="block w-full min-w-0 cursor-pointer text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 rounded"
        >
          <h3 className="truncate text-[16px] font-bold leading-snug tracking-tight text-slate-900 transition-colors hover:text-primary">
            {issue.title}
          </h3>
        </button>

        {/* C. Issue Image (or Clean Placeholder) */}
        <button
          type="button"
          onClick={() => onOpenDetails(issue)}
          className="block w-full cursor-pointer overflow-hidden rounded-2xl border border-border bg-slate-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
        >
          {issue.imageUrl ? (
            <img
              src={issue.imageUrl}
              alt={issue.imageAlt ?? issue.title}
              className="aspect-[16/9] w-full object-cover transition-transform duration-300 hover:scale-[1.015]"
              loading="lazy"
            />
          ) : (
            <div className="flex aspect-[16/7] w-full flex-col items-center justify-center gap-1.5 bg-gradient-to-br from-slate-50 via-slate-100/80 to-accent/35 text-muted-foreground">
              <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/90 text-slate-400 shadow-xs">
                <ImageOff className="h-5 w-5" aria-hidden="true" />
              </div>
              <span className="text-xs font-medium text-slate-500">
                No photo attached · {issue.category}
              </span>
            </div>
          )}
        </button>

        {/* D. Issue Description (1 Line Collapsed + Independent Read more / Show less) */}
        <div className="space-y-1">
          <div className={cn(!isExpanded && 'flex items-baseline gap-1.5')}>
            <p
              className={cn(
                'text-sm leading-relaxed text-slate-700',
                !isExpanded && 'min-w-0 flex-1 truncate',
              )}
            >
              {issue.description}
            </p>
            {!isExpanded && (
              <button
                type="button"
                onClick={() => setIsExpanded(true)}
                className="shrink-0 cursor-pointer text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
              >
                Read more
              </button>
            )}
          </div>
          {isExpanded && (
            <button
              type="button"
              onClick={() => setIsExpanded(false)}
              className="cursor-pointer text-xs font-semibold text-primary hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring rounded"
            >
              Show less
            </button>
          )}
        </div>

        {/* E. Issue Metadata */}
        <div className="flex flex-wrap items-center gap-1.5 text-xs">
          <span className="rounded-full bg-slate-100 px-2.5 py-0.5 font-medium text-slate-700">
            {issue.category}
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-border/80 bg-card px-2.5 py-0.5 text-[11px] font-medium text-slate-600">
            <ShieldCheck className="h-3 w-3 text-primary" aria-hidden="true" />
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

        {/* F. Post Interactions (Clean Single Horizontal Row) */}
        <div className="flex items-center justify-between gap-2 border-t border-border/60 pt-2.5">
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
                  : 'text-slate-600 hover:bg-muted hover:text-primary',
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
                  ? 'bg-emerald-50 text-emerald-700'
                  : 'text-slate-600 hover:bg-muted hover:text-primary',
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
              aria-label={issue.isBookmarked ? 'Remove bookmark' : 'Bookmark issue'}
              title={issue.isBookmarked ? 'Bookmarked' : 'Bookmark'}
              className={cn(
                'inline-flex cursor-pointer items-center justify-center rounded-full p-1.5 transition-colors',
                issue.isBookmarked
                  ? 'bg-indigo-50 text-primary'
                  : 'text-slate-600 hover:bg-muted hover:text-primary',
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
          <div className="space-y-3 rounded-xl border border-border bg-slate-50/75 p-3">
            {issue.comments.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                No comments yet. Share an update or landmark detail below.
              </p>
            ) : (
              <div className="space-y-2.5">
                {issue.comments.map((comment) => (
                  <div key={comment.id} className="flex items-start gap-2.5">
                    <UserAvatar
                      name={comment.authorName}
                      size="sm"
                      className="h-7 w-7 text-[10px]"
                    />
                    <div className="min-w-0 flex-1 rounded-xl bg-card px-3 py-2 text-xs shadow-[0_1px_1px_rgba(15,23,42,0.03)]">
                      <div className="flex flex-wrap items-center gap-1.5">
                        <span className="font-semibold text-slate-900">
                          {comment.authorName}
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
                      <p className="mt-1 leading-relaxed text-slate-700">
                        {comment.text}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}

            <form onSubmit={handleCommentSubmit} className="flex items-center gap-2">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Add a helpful comment or local update..."
                className="h-9 flex-1 rounded-full border border-border bg-card px-3.5 text-xs text-slate-900 placeholder:text-muted-foreground focus:border-primary focus:outline-none"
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
