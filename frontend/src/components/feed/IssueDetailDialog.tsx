import { Link } from 'react-router-dom'
import { useCivicFeed } from '@/hooks/useCivicFeed'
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
import { IssueImageGallery } from '@/components/feed/IssueImageGallery'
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
  onAddComment: (id: string, text: string) => Promise<boolean>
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

  const { mutate } = useCivicFeed()
  const [feedback, setFeedback] = useState('')
  const [sending, busy] = useState(false)
  async function respond(kind: string) {
    if (!issue || sending) return
    busy(true)
    if (await mutate('reports/' + issue.id, { kind, text: feedback }))
      setFeedback('')
    busy(false)
  }
  if (!issue) return null

  async function handleSubmit(e: FormEvent) {
    e.preventDefault()
    if (!issue || !commentText.trim()) return
    if (!(await onAddComment(issue.id, commentText.trim()))) return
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
              {issue.demo ? ' · Demo' : ''}
            </span>
          </div>
          <DialogTitle className="mt-1">{issue.title}</DialogTitle>
          <DialogDescription className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
            <span className="inline-flex items-center gap-1">
              <MapPin className="h-3.5 w-3.5 text-primary" />
              {issue.locality}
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
            <Link
              to={'/users/' + issue.authorHandle}
              onClick={() => onOpenChange(false)}
              className="flex items-center gap-2.5"
            >
              <UserAvatar
                src={issue.avatar}
                name={issue.authorName}
                size="sm"
              />
              <div className="text-xs">
                <p className="font-semibold text-foreground">
                  {issue.authorName}
                </p>
                <p className="text-muted-foreground">
                  Reported {issue.timeAgo}
                </p>
              </div>
            </Link>
            <span className="rounded-md bg-muted px-2.5 py-1 text-xs font-medium text-foreground">
              {issue.category}
            </span>
          </div>

          <p className="whitespace-pre-wrap text-sm leading-relaxed text-foreground">
            {issue.description}
          </p>

          {issue.updates.some((u) => u.completion) && (
            <p className="text-xs text-muted-foreground">Before repair</p>
          )}
          <IssueImageGallery
            className="full-photo"
            images={issue.images}
            fallbackUrl={issue.imageUrl}
            fallbackAlt={issue.imageAlt ?? issue.title}
            categoryLabel={issue.category}
          />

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
                className={cn(
                  'h-3.5 w-3.5',
                  issue.isBookmarked && 'fill-primary',
                )}
              />
              {issue.isBookmarked ? 'Saved' : 'Bookmark'}
            </Button>
          </div>

          {issue.demo && (
            <div className="space-y-1 text-xs text-muted-foreground">
              <h4 className="font-bold uppercase tracking-wider">
                Demo AI classification
              </h4>
              <p>
                {issue.demo.detection} · {issue.demo.confidence}% confidence ·{' '}
                {issue.demo.severity} severity
              </p>
              <p>Category · {issue.category}</p>
              <p>
                Recommended department · {issue.department} ·{' '}
                {issue.demo.officer}
              </p>
              <p>
                Demo priority · {issue.priority} ·{' '}
                {issue.priority !== issue.demo.severity
                  ? [...issue.updates]
                      .reverse()
                      .find(
                        (u) =>
                          u.status === 'in_progress' ||
                          u.status === 'completed' ||
                          u.status === 'verified',
                      )?.detail
                  : issue.demo.reason}
              </p>
              <p>
                Simulated results and department activity. No live image
                analysis or government contact.
              </p>
            </div>
          )}
          {/* Resolution Updates Timeline */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Resolution Timeline
            </h4>
            <ol className="space-y-3 border-l-2 border-border pl-4">
              {issue.updates.map((update) => (
                <li key={update.id} className="relative">
                  <span
                    className={cn(
                      'absolute -left-[22px] top-1 flex h-3.5 w-3.5 items-center justify-center rounded-full border-2 border-white',
                      update.status === 'resolved'
                        ? 'bg-primary'
                        : update.status === 'in_progress'
                          ? 'bg-primary'
                          : 'bg-primary',
                    )}
                  />
                  <div className="space-y-0.5 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-foreground">
                        {update.label}
                      </span>
                      <span className="text-muted-foreground">
                        {update.timestamp}
                      </span>
                    </div>
                    <p className="text-muted-foreground">{update.detail}</p>
                    {update.completion && (
                      <>
                        <p>After repair</p>
                        <IssueImageGallery
                          className="full-photo"
                          fallbackUrl={update.completion}
                          fallbackAlt="Completion photograph"
                        />
                      </>
                    )}
                    <p className="inline-flex items-center gap-1 text-[11px] font-medium text-foreground">
                      <CheckCircle2 className="h-3 w-3" />
                      {update.department}
                    </p>
                  </div>
                </li>
              ))}
            </ol>
          </div>

          {issue.demo &&
            issue.isMine &&
            ['awaiting', 'resolved', 'reopened'].includes(issue.status) && (
              <div className="space-y-3">
                <label className="text-sm font-semibold">
                  Citizen feedback
                  <textarea
                    maxLength={1500}
                    className="block w-full border border-input rounded-lg p-3 text-sm font-normal"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value)}
                    placeholder="Tell the crew what you observed"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  {issue.status === 'awaiting' && (
                    <Button
                      size="sm"
                      className="rounded-full"
                      disabled={sending}
                      onClick={() => respond('confirm')}
                    >
                      Confirm resolved
                    </Button>
                  )}
                  {issue.status !== 'reopened' && (
                    <Button
                      size="sm"
                      variant="outline"
                      className="rounded-full"
                      disabled={sending}
                      onClick={() => respond('reopen')}
                    >
                      Reopen complaint
                    </Button>
                  )}
                  <Button
                    size="sm"
                    variant="outline"
                    className="rounded-full"
                    disabled={sending || !feedback.trim()}
                    onClick={() => respond('feedback')}
                  >
                    Add feedback
                  </Button>
                </div>
              </div>
            )}
          {/* Comments Thread */}
          <div className="space-y-3">
            <h4 className="text-xs font-bold uppercase tracking-wider text-muted-foreground">
              Community Discussion ({issue.comments.length})
            </h4>
            <div className="space-y-2.5">
              {issue.comments.map((comment) => (
                <div key={comment.id} className="flex items-start gap-2.5">
                  <Link
                    to={'/users/' + comment.authorHandle}
                    onClick={() => onOpenChange(false)}
                  >
                    <UserAvatar
                      src={comment.avatar}
                      name={comment.authorName}
                      size="sm"
                    />
                  </Link>
                  <div className="min-w-0 flex-1 rounded-xl border border-border bg-muted/75 px-3.5 py-2.5 text-xs">
                    <div className="flex flex-wrap items-center gap-1.5">
                      <span className="font-semibold text-foreground">
                        <Link
                          to={'/users/' + comment.authorHandle}
                          onClick={() => onOpenChange(false)}
                        >
                          {comment.authorName}
                        </Link>
                      </span>
                      {comment.isAuthority && (
                        <span className="rounded bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
                          Municipal Team
                        </span>
                      )}
                      <span className="text-muted-foreground">
                        {comment.timeAgo}
                      </span>
                    </div>
                    <p className="mt-1 leading-relaxed text-foreground">
                      {comment.text}
                    </p>
                  </div>
                </div>
              ))}
            </div>

            <form
              onSubmit={handleSubmit}
              className="flex items-center gap-2 pt-1"
            >
              <input
                type="text"
                maxLength={1500}
                value={commentText}
                onChange={(e) => setCommentText(e.target.value)}
                placeholder="Write a comment or add ground context..."
                className="min-w-0 h-10 flex-1 rounded-full border border-border bg-card px-4 text-sm text-foreground placeholder:text-muted-foreground focus:border-primary focus:outline-none"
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
