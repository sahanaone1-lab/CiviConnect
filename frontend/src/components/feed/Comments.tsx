import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { Send } from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue, IssueComment } from '@/types/issue'
import { api } from '@/utils/api'
import { cn } from '@/utils/cn'

let nextTempId = 0

export function Comments({ issue }: { issue: CivicIssue }) {
  const { me, staff, communicationReady, changeComment } = useCivicFeed()
  const [draft, setDraft] = useState('')
  const [reply, setReply] = useState<IssueComment>()
  const [removing, remove] = useState('')
  const [reason, setReason] = useState('')
  const [error, setError] = useState('')
  const path = 'reports/' + issue.id + '/comments'
  const byId = new Map(issue.comments.map((c) => [c.id, c]))
  const visibleCount = issue.comments.filter((c) => !c.deleted).length

  async function post(e: FormEvent) {
    e.preventDefault()
    const text = draft.trim()
    if (!text) return
    const targetReply = reply
    const tempId = `pending-${Date.now()}-${++nextTempId}`
    const pending: IssueComment = {
      id: tempId,
      text,
      mine: true,
      authorName: me.name,
      authorHandle: me.handle,
      avatar: me.avatar,
      ward: me.ward,
      isAuthority: staff,
      timeAgo: 'Sending…',
      parentId: targetReply?.id,
      pending: true,
    }
    setDraft('')
    setError('')
    setReply(undefined)
    changeComment(issue.id, tempId, pending)
    try {
      const saved = await api<{ id: string; timeAgo: string }>(path, {
        text,
        parentId: targetReply?.id,
      })
      changeComment(issue.id, tempId, { ...pending, ...saved, pending: false })
    } catch (err) {
      changeComment(issue.id, tempId)
      setDraft((current) => [text, current].filter(Boolean).join(' '))
      if (targetReply) setReply(targetReply)
      setError((err as Error).message)
    }
  }

  async function erase(c: IssueComment) {
    const deleteReason = reason.trim()
    setError('')
    remove('')
    setReason('')
    if (reply?.id === c.id) setReply(undefined)
    changeComment(issue.id, c.id, { ...c, text: '', deleted: true })
    try {
      await api(path + '/' + c.id + '/delete', { reason: deleteReason })
    } catch (err) {
      changeComment(issue.id, c.id)
      setError((err as Error).message)
    }
  }

  return (
    <section className="space-y-3 rounded-xl border border-border bg-muted/75 p-3 text-xs">
      <strong>Comments ({visibleCount})</strong>
      {issue.comments.map((c) => {
        const parent = c.parentId && byId.get(c.parentId)
        const handle = c.authorHandle?.replace(/^@/, '') ?? ''
        return (
          <div key={c.id} className="flex gap-2">
            <Link to={'/users/' + handle}>
              <UserAvatar src={c.avatar} name={c.authorName} size="sm" />
            </Link>
            <div
              className={cn(
                'min-w-0 flex-1 rounded-xl p-3 transition-opacity',
                c.isAuthority && !c.deleted
                  ? 'border border-primary/25 bg-accent/20'
                  : 'bg-card',
                c.pending && 'opacity-80',
              )}
            >
              <div className="flex flex-wrap items-center gap-x-1">
                <Link
                  className="font-semibold text-foreground hover:text-primary"
                  to={'/users/' + handle}
                >
                  {c.authorName}
                </Link>
                {c.isAuthority && (
                  <strong className="rounded bg-accent px-1.5 py-0.5 text-[10px] font-bold text-secondary">
                    Authority
                  </strong>
                )}
                <span className="text-muted-foreground">· {c.timeAgo}</span>
              </div>
              {parent && (
                <blockquote className="my-1.5 truncate border-l-2 border-primary/40 pl-2 text-muted-foreground">
                  {parent.authorName} ·{' '}
                  {parent.deleted ? 'This comment was deleted.' : parent.text}
                </blockquote>
              )}
              <p
                className={cn(
                  'my-1 whitespace-pre-wrap',
                  c.deleted && 'italic text-muted-foreground',
                )}
              >
                {c.deleted ? 'This comment was deleted.' : c.text}
              </p>
              {!c.deleted && !c.pending && (
                <div className="flex gap-3 text-primary">
                  {communicationReady && (
                    <button
                      type="button"
                      className="cursor-pointer font-medium hover:underline"
                      onClick={() => setReply(c)}
                    >
                      Reply
                    </button>
                  )}
                  {c.mine && (
                    <button
                      type="button"
                      className="cursor-pointer font-medium hover:underline"
                      onClick={() => {
                        remove(c.id)
                        setReason('')
                      }}
                    >
                      Delete
                    </button>
                  )}
                </div>
              )}
              {removing === c.id && (
                <div className="mt-2 space-y-2 border-t border-border/60 pt-2">
                  {communicationReady && (
                    <input
                      className="w-full rounded-lg border border-border bg-background px-2.5 py-1.5 text-xs"
                      maxLength={300}
                      placeholder="Optional deletion reason"
                      value={reason}
                      onChange={(e) => setReason(e.target.value)}
                    />
                  )}
                  <div className="flex gap-2">
                    <button
                      type="button"
                      className="cursor-pointer rounded-full bg-primary px-3 py-1 font-semibold text-white"
                      onClick={() => erase(c)}
                    >
                      Confirm delete
                    </button>
                    <button
                      type="button"
                      className="cursor-pointer rounded-full border border-border px-3 py-1 font-semibold text-foreground hover:bg-muted"
                      onClick={() => remove('')}
                    >
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </div>
          </div>
        )
      })}
      {reply && (
        <div className="flex items-center justify-between rounded-lg bg-card px-2.5 py-1.5 text-muted-foreground">
          <span className="truncate">Replying to {reply.authorName}</span>
          <button
            type="button"
            className="ml-2 cursor-pointer font-semibold text-primary hover:underline"
            onClick={() => setReply(undefined)}
          >
            Cancel
          </button>
        </div>
      )}
      <form className="flex gap-2" onSubmit={post}>
        <input
          aria-label="Public comment"
          maxLength={1500}
          value={draft}
          onChange={(e) => setDraft(e.target.value)}
          placeholder="Add a helpful comment or local update..."
          className="h-9 min-w-0 flex-1 rounded-full border border-border bg-card px-3 text-sm"
        />
        <button
          type="submit"
          disabled={!draft.trim()}
          aria-label="Post comment"
          className="cursor-pointer rounded-full bg-primary p-2 text-white transition-opacity disabled:cursor-not-allowed disabled:opacity-40"
        >
          <Send size={16} />
        </button>
      </form>
      {error && (
        <p role="alert" className="text-red-700">
          {error}
        </p>
      )}
      <p className="text-[11px] text-muted-foreground">
        Deleted comments may be retained for authorised complaint verification.
      </p>
    </section>
  )
}
