import {PrivateChat} from './PrivateChat'
import { Fragment, useEffect, useId, useState } from 'react'
import { Check, ChevronDown, CircleDot } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type {
  CivicIssue,
  ComplaintHistory,
  IssueStatus,
  ResolutionUpdate,
} from '@/types/issue'
import { ComplaintPhoto } from './ComplaintPhoto'

const stages = {
  reported: 'Complaint Submitted',
  forwarded: 'Assigned to Department',
  verified: 'Viewed by Authority',
  in_progress: 'Work In Progress',
  completed: 'Resolution Submitted',
  awaiting: 'Awaiting Citizen Confirmation',
  resolved: 'Confirmed Resolved',
  reopened: 'Reopened',
}
type Stage = keyof typeof stages
const route: Stage[] = [
  'reported',
  'forwarded',
  'verified',
  'in_progress',
  'completed',
  'awaiting',
  'resolved',
]

function Timeline({ history }: { history: ComplaintHistory }) {
  const { updates, department, status } = history
  // Only the complaint row determines current status. Reopened cases retain
  // earlier decisions and photos, but begin a fresh review cycle.
  const current =
    status === 'reported' || status === 'classified'
      ? department
        ? 'forwarded'
        : 'reported'
      : status
  const events = updates.map((u) => u.status)
  const lastReopen = events.lastIndexOf('reopened')
  const index =
    current === 'forwarded'
      ? Math.max(events.lastIndexOf(current), events.lastIndexOf('assigned'))
      : events.lastIndexOf(current)
  const activeIndex = index < lastReopen ? -1 : index
  const pending = route.slice(
    current === 'reopened' ? 2 : route.indexOf(current) + 1,
  )
  function entry(
    stage: Stage | ResolutionUpdate['status'],
    active: boolean,
    update?: ResolutionUpdate,
  ) {
    const label = stage in stages ? stages[stage as Stage] : update?.label
    return (
      <li
        key={update?.id ?? stage}
        aria-current={active ? 'step' : undefined}
        className="relative pb-4 pl-5 last:pb-0"
      >
        <span
          className={
            'absolute -left-2.5 top-0 grid size-5 place-items-center rounded-full ' +
            (active
              ? 'bg-secondary text-white ring-2 ring-accent'
              : 'bg-accent text-secondary')
          }
        >
          {active ? <CircleDot size={14} /> : <Check size={13} />}
        </span>
        <div className="flex flex-wrap items-center gap-2">
          <strong className={active ? 'text-secondary' : ''}>{label}</strong>
          {active && (
            <span className="rounded-full bg-accent px-2 py-0.5 text-[11px] font-semibold text-secondary">
              Current
            </span>
          )}
        </div>
        {update && (
          <>
            <p className="text-xs text-muted-foreground">
              {[update.timestamp, update.actor].filter(Boolean).join(' · ')}
            </p>
            {update.detail && update.detail !== update.label && (
              <p className="mt-1 whitespace-pre-wrap">{update.detail}</p>
            )}
            {update.completion && (
              <ComplaintPhoto
                variant="feed"
                src={update.completion}
                alt="Resolution photograph"
                className="mt-2 max-h-80 w-full bg-muted object-contain"
              />
            )}
          </>
        )}
        {!update && stage === 'forwarded' && department}
      </li>
    )
  }
  const assigned = updates.some(
    (u) => u.status === 'forwarded' || u.status === 'assigned',
  )
  const endOfIntake = Math.max(
    events.lastIndexOf('reported'),
    events.lastIndexOf('classified'),
  )
  return (
    <ol className="ml-2 border-l border-border text-sm">
      {updates.map((u, n) => (
        <Fragment key={u.id}>
          {entry(u.status, n === activeIndex, u)}
          {n === endOfIntake &&
            department &&
            !assigned &&
            entry('forwarded', current === 'forwarded')}
        </Fragment>
      ))}
      {activeIndex < 0 && current !== 'forwarded' && entry(current, true)}
      {pending.map((stage) => (
        <li
          key={stage}
          className="relative pb-2 pl-5 text-xs text-muted-foreground last:pb-0"
        >
          <span className="absolute -left-1.5 top-0.5 size-3 rounded-full border border-muted-foreground bg-card" />
          {stage === 'resolved'
            ? 'Confirmed Resolved or Reopened'
            : stages[stage]}{' '}
          · Pending
        </li>
      ))}
    </ol>
  )
}

function CitizenResponse({ id, status }: { id: string; status: IssueStatus }) {
  const { mutate } = useCivicFeed()
  const [feedback, setFeedback] = useState('')
  const [sending, setSending] = useState(false)
  async function respond(kind: string) {
    if (sending) return
    setSending(true)
    if (await mutate('reports/' + id, { kind, text: feedback.trim() }))
      setFeedback('')
    setSending(false)
  }
  return (
    <div className="space-y-2 border-t pt-3">
      <label className="text-sm font-semibold">
        Citizen feedback
        <textarea
          maxLength={1500}
          className="mt-1 block w-full rounded-lg border bg-card p-3 text-sm font-normal"
          value={feedback}
          onChange={(e) => setFeedback(e.target.value)}
          placeholder={
            status === 'reopened'
              ? 'Add feedback'
              : 'Describe the issue to reopen, or leave feedback'
          }
        />
      </label>
      <div className="flex flex-wrap gap-2">
        {status === 'awaiting' && (
          <Button
            size="sm"
            disabled={sending}
            onClick={() => respond('confirm')}
          >
            Confirm resolved
          </Button>
        )}
        {status !== 'reopened' && (
          <Button
            size="sm"
            variant="outline"
            disabled={sending || !feedback.trim()}
            onClick={() => respond('reopen')}
          >
            Reopen complaint
          </Button>
        )}
        <Button
          size="sm"
          variant="outline"
          disabled={sending || !feedback.trim()}
          onClick={() => respond('feedback')}
        >
          Add feedback
        </Button>
      </div>
    </div>
  )
}

export function ComplaintProgress({ issue }: { issue: CivicIssue }) {
  const { loadProgress, me } = useCivicFeed()
  const [details,detail]=useState(false)
  const panel = useId()
  const [open, setOpen] = useState(false)
  const [attempt, retry] = useState(0)
  const [result, setResult] = useState<{
    key: string
    data?: ComplaintHistory
  }>()
  const { id, progressVersion, status, department, officer, priority } = issue
  const version = [progressVersion, status, priority].join('-')
  const key = [me.id, id, version, department, officer].join('|')
  const summary =
    status === 'awaiting'
      ? 'Your confirmation is needed'
      : status === 'reported' && department !== 'Unassigned'
        ? stages.forwarded
        : status === 'classified'
          ? 'Classified'
          : stages[status]
  useEffect(() => {
    if (!open) return
    let live = true
    loadProgress(id, key, version).then(
      (data) => {
        if (live) setResult({ key, data })
      },
      () => {
        if (live) setResult({ key })
      },
    )
    return () => {
      live = false
    }
  }, [open, key, id, version, loadProgress, attempt])
  const history = result?.key === key ? result.data : undefined
  return (
    <div className="min-w-0 [overflow-wrap:anywhere]">
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          aria-expanded={open}
          aria-controls={panel}
          onClick={() => {detail(false);setOpen(v=>!v)}}
          className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
        >
          {open ? 'Hide Progress' : 'View Progress'}
          <ChevronDown size={14} className={open ? 'rotate-180' : ''} />
        </button>
        {issue.isMine && (
          <button
            type="button"
            className="cursor-pointer rounded-full border border-primary/30 px-3 py-1.5 text-xs font-semibold text-primary hover:bg-muted"
            aria-expanded={details && open}
            onClick={() => {
              const next = !(details && open)
              setOpen(next)
              detail(next)
            }}
          >
            {details && open
              ? 'Hide Complaint Details'
              : 'View Complaint Details'}
          </button>
        )}
        {issue.isMine && (
          <span className="text-xs font-medium text-muted-foreground">
            {issue.ticketCode} · {summary}
          </span>
        )}
      </div>
      {issue.isMine && <PrivateChat key={issue.officer ?? 'unassigned'} issue={issue} />}
      <div
        id={panel}
        aria-hidden={!open}
        inert={!open}
        className={
          'grid transition-[grid-template-rows,visibility] duration-200 motion-reduce:transition-none ' +
          (open ? 'grid-rows-[1fr] visible' : 'grid-rows-[0fr] invisible')
        }
      >
        <div className="min-h-0 overflow-hidden">
          {history ? (
            <div className="mt-3 space-y-4 rounded-xl border bg-muted/40 p-3">
              <p className="text-xs font-semibold">
                {[
                  issue.ticketCode,
                  issue.category,
                  history.department,
                  history.officer,
                  issue.priority + ' priority',
                ]
                  .filter(Boolean)
                  .join(' · ')}
              </p>
              {issue.isMine && details && (
                <section className="space-y-3 rounded-lg border border-border bg-card p-3 text-sm">
                  <div className="grid gap-1.5 text-xs sm:grid-cols-2">
                    <p>
                      <strong className="text-foreground">Complaint ID:</strong>{' '}
                      {issue.ticketCode} ·{' '}
                      <span className="text-muted-foreground">{issue.id}</span>
                    </p>
                    <p>
                      <strong className="text-foreground">Submitted:</strong>{' '}
                      {new Date(issue.createdAtMs).toLocaleString('en-IN')}
                    </p>
                    <p>
                      <strong className="text-foreground">Status:</strong>{' '}
                      {summary}
                    </p>
                    <p>
                      <strong className="text-foreground">Affected citizens:</strong>{' '}
                      {issue.affectedCount}
                    </p>
                    <p>
                      <strong className="text-foreground">Detected category:</strong>{' '}
                      {issue.classification?.detection ??
                        issue.demo?.detection ??
                        issue.category}
                    </p>
                    <p>
                      <strong className="text-foreground">Department:</strong>{' '}
                      {history.department ?? 'Awaiting assignment'}
                    </p>
                    {history.officer && (
                      <p>
                        <strong className="text-foreground">Assigned authority:</strong>{' '}
                        {history.officer}
                      </p>
                    )}
                    <p className="sm:col-span-2">
                      <strong className="text-foreground">Priority:</strong>{' '}
                      <span className="capitalize">{issue.priority}</span> ·{' '}
                      {history.updates
                        .filter(
                          (u) =>
                            u.status === 'priority' ||
                            u.status === 'classified',
                        )
                        .at(-1)?.detail ??
                        issue.classification?.reason ??
                        'No reason recorded'}
                    </p>
                  </div>
                  <div className="space-y-1 border-t border-border/60 pt-2">
                    <strong className="text-xs text-foreground">
                      Description
                    </strong>
                    <p className="whitespace-pre-wrap text-sm">
                      {issue.description}
                    </p>
                  </div>
                  {(issue.images?.length ? issue.images : issue.imageUrl ? [{ url: issue.imageUrl, alt: issue.imageAlt ?? issue.title }] : []).length > 0 && (
                    <div className="grid gap-2 sm:grid-cols-2">
                      {(issue.images?.length
                        ? issue.images
                        : [
                            {
                              url: issue.imageUrl!,
                              alt: issue.imageAlt ?? issue.title,
                            },
                          ]
                      ).map((image) => (
                        <ComplaintPhoto
                          key={image.url}
                          src={image.url}
                          alt={image.alt}
                          className="max-h-72 w-full rounded-lg bg-muted object-contain"
                        />
                      ))}
                    </div>
                  )}
                  {history.updates.some(
                    (u) => u.status === 'remark' || u.status === 'completed',
                  ) && (
                    <div className="space-y-1.5 border-t border-border/60 pt-2 text-xs">
                      <strong className="text-foreground">
                        Authority remarks
                      </strong>
                      {history.updates
                        .filter(
                          (u) =>
                            u.status === 'remark' || u.status === 'completed',
                        )
                        .map((u) => (
                          <div
                            key={'remark-' + u.id}
                            className="rounded-lg bg-muted/60 p-2"
                          >
                            <p className="whitespace-pre-wrap text-foreground">
                              {u.detail}
                            </p>
                            <p className="mt-0.5 text-[11px] text-muted-foreground">
                              {[u.actor, u.timestamp]
                                .filter(Boolean)
                                .join(' · ')}
                            </p>
                          </div>
                        ))}
                    </div>
                  )}
                </section>
              )}
              <Timeline history={history} />
              {issue.isMine &&
                ['awaiting', 'resolved', 'reopened'].includes(
                  history.status,
                ) && <CitizenResponse id={id} status={history.status} />}
            </div>
          ) : result?.key === key ? (
            <button
              type="button"
              className="py-3 text-sm underline"
              onClick={() => {
                setResult(undefined)
                retry((v) => v + 1)
              }}
            >
              Could not load progress. Retry
            </button>
          ) : (
            open && (
              <p role="status" className="py-3 text-sm">
                Loading progress…
              </p>
            )
          )}
        </div>
      </div>
    </div>
  )
}
