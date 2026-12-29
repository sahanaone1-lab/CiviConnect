import { type FormEvent, useState } from 'react'
import {
  BellPlus,
  BellRing,
  Bookmark,
  CheckCircle2,
  MapPin,
  Send,
  ShieldCheck,
} from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { AffectedButton } from '@/components/feed/AffectedButton'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import { StatusPill } from '@/components/feed/StatusPill'
import { Button } from '@/components/ui/button'
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
} from '@/components/ui/dialog'
import { cn } from '@/utils/cn'
import type { CivicIssue } from '@/types/issue'

interface IssueDetailDialogProps {
  issue: CivicIssue | null
  open: boolean
  onOpenChange: (open: boolean) => void
  onToggleAffected: (id: string) => void
  onToggleBookmark: (id: string) => void
  onToggleFollow: (id: string) => void
  onAddComment: (id: string, text: string) => void
}

export function IssueDetailDialog({
  issue,
  open,
  onOpenChange,
  onToggleAffected,
  onToggleBookmark,
  onToggleFollow,
  onAddComment,
}: IssueDetailDialogProps) {
  const [commentText, setCommentText] = useState('')

  if (!issue) return null

  function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!issue || !commentText.trim()) return
    onAddComment(issue.id, commentText.trim())
    setCommentText('')
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogHeader>
          <div className="flex flex-wrap items-center gap-2">
            <PriorityBadge priority={issue.priority} />
            <StatusPill status={issue.status} />
            <span className="font-mono text-xs text-muted-foreground">
              #{issue.ticketCode}
            </span>
          </div>
          <DialogTitle className="mt-1">{issue.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-teal-600" />
              {issue.ward} · {issue.locality}
            </span>
            <span className="inline-flex items-center gap-1">
              <ShieldCheck className="h-3.5 w-3.5 text-primary" />
              {issue.department}
            </span>
          </DialogDescription>
        </DialogHeader>

        <div className="flex-1 space-y-5 overflow-y-auto px-6 py-5">
          {/* Reporter */}
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <UserAvatar name={issue.authorName} size="sm" />
              <div className="text-xs">
                <p className="font-semibold text-slate-900">{issue.authorName}</p>
                <p className="text-muted-foreground">
                  {issue.authorHandle} · Reported {issue.timeAgo}
                </p>
              </div>
            </div>
            <span className="rounded-md bg-slate-100 px-2.5 py-1 text-xs font-medium text-slate-700">
              {issue.category}
            </span>
          </div>

          <p className="text-sm leading-relaxed text-slate-700">
            {issue.description}
          </p>

          {issue.imageUrl && (
            <div className="overflow-hidden rounded-xl border border-border bg-slate-100">
              <img
                src={issue.imageUrl}
                alt={issue.imageAlt ?? issue.title}
                className="max-h-72 w-full object-cover"
              />
            </div>
          )}

          {/* Action Row */}
          <div className="flex flex-wrap items-center gap-2 border-y border-border py-3">
            <AffectedButton
              count={issue.affectedCount}
              isAffected={issue.isAffectedByMe}
              onToggle={() => onToggleAffected(issue.id)}
            />
            <Button
              type="button"
              variant={issue.isFollowing ? 'soft' : 'outline'}
              size="sm"
              className="rounded-full"
              onClick={() => onToggleFollow(issue.id)}
            >
              {issue.isFollowing ? (
                <BellRing className="h-3.5 w-3.5" />
              ) : (
                <BellPlus className="h-3.5 w-3.5" />
              )}
              {issue.isFollowing ? 'Following' : 'Follow Updates'}
            </Button>
            <Button
              type="button"
              variant={issue.isBookmarked ? 'soft' : 'outline'}
              size="sm"
              className="rounded-full"
              onClick={() => onToggleBookmark(issue.id)}
            >
              <Bookmark
                className={cn('h-3.5 w-3.5', issue.isBookmarked && 'fill-primary')}
              />
              {issue.isBookmarked ? 'Saved' : 'Bookmark'}
            </Button>
          </div>

          {/* Resolution Updates Timeline */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Resolution Timeline
            </h4>
            <ol className="space-y-3 border-l-2 border-teal-200 pl-4">
              {issue.updates.map((update) => (
                <li key={update.id} className="relative">
                  <span
                    className={cn(
                      'absolute -left-[22px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white',
                      update.status === 'resolved'
                        ? 'bg-emerald-600'
                        : update.status === 'in_progress'
                          ? 'bg-teal-600'
                          : 'bg-primary',
                    )}
                  />
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {update.label}
                      </span>
                      <span className="text-muted-foreground">
                        {update.timestamp}
                      </span>
                    </div>
                    <p className="text-slate-600">{update.detail}</p>
                    <p className="inline-flex items-center gap-1 text-[11px] font-medium text-teal-700">
                      <CheckCircle2 className="h-3 w-3" />
                      {update.department}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {/* Comments Thread */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Community Discussion ({issue.comments.length})
            </h4>
            <div className="space-y-2.5">
              {issue.comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-2.5">
                  <UserAvatar name={comment.authorName} size="sm" />
                  <div className="min-w-0 flex-1 rounded-xl border border-border bg-slate-50/75 px-3.5 py-2.5 text-xs">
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
                        {comment.ward} · {comment.timeAgo}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-slate-700">
                      {comment.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-1">
              <input
                type="text"
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or add ground context..."
                className="h-10 flex-1 rounded-full border border-border bg-card px-4 text-sm text-slate-900 placeholder:text-muted-foreground focus:border-primary focus:outline-none"
              />
              <Button
                type="submit"
                size="icon"
                disabled={!commentText.trim()}
                className="h-10 w-10 rounded-full"
                aria-label="Send comment"
              >
                <Send className="h-4 w-4" />
              </Button>
            </form>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  )
}
