import { ComplaintPhoto } from '@/components/feed/ComplaintPhoto'
import { Link } from 'react-router-dom'
import { MapPin, Users, ArrowUpRight, Clock3 } from 'lucide-react'
import { PriorityBadge } from '@/components/feed/PriorityBadge'
import type { CivicIssue } from '@/types/issue'
export const localityKey = (name: string) =>
  name
    .trim()
    .toLowerCase()
    .replace(/\s*,\s*/g, ', ')
    .replace(/\s+/g, ' ')
export const levels = ['critical', 'high', 'low'] as const
export const priorityTone = {
  critical: 'bg-red-50 text-red-800 border-red-200',
  high: 'bg-amber-50 text-amber-800 border-amber-200',
  low: 'bg-emerald-50 text-emerald-800 border-emerald-200',
}
export const stages = {
  reported: 'Submitted',
  classified: 'Submitted',
  forwarded: 'Submitted',
  verified: 'Viewed',
  in_progress: 'In Progress',
  reopened: 'Reopened',
  awaiting: 'Awaiting Citizen Confirmation',
  resolved: 'Confirmed Resolved',
}
export const done = (i: CivicIssue) =>
  ['awaiting', 'resolved'].includes(i.status)
export const completion = (i: CivicIssue) =>
  i.updates
    .filter((u) => u.status === 'awaiting' || u.status === 'completed')
    .at(-1)
export const completedAt = (i: CivicIssue) =>
  completion(i)?.at ?? i.updates.find((u) => u.status === 'resolved')?.at ?? 0
export const date = (ms: number) =>
  new Date(ms).toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'Asia/Kolkata',
  })
export const duration = (h: number) =>
  h < 1
    ? '<1 hour'
    : h < 24
      ? Math.floor(h) + ' h'
      : Math.floor(h / 24) + ' d ' + Math.floor(h % 24) + ' h'
export const order = (a: CivicIssue, b: CivicIssue) =>
  b.rank!.score - a.rank!.score || a.createdAtMs - b.createdAtMs
export const detail = (i: CivicIssue) => '/municipal/complaints/' + i.id
export const tab = { target: '_blank', rel: 'noopener noreferrer' }
export const field =
  'min-w-0 max-w-full rounded-xl border bg-card px-3 py-2 text-sm'
export function Badges({ issue: i }: { issue: CivicIssue }) {
  const r = i.rank!
  return (
    <div className="flex flex-wrap gap-2 items-center text-xs font-semibold">
      <PriorityBadge priority={r.band} className={priorityTone[r.band]} />
      <span>{stages[i.status]}</span>
      {!done(i) && (
        <span
          className={
            'inline-flex items-center gap-1 ' +
            (r.hours >= r.target ? 'text-red-800' : 'text-muted-foreground')
          }
        >
          <Clock3 size={13} />
          {r.hours >= r.target ? 'Overdue' : 'Pending'} · {duration(r.hours)}
        </span>
      )}
    </div>
  )
}
export function Ticket({ issue: i }: { issue: CivicIssue }) {
  const after = i.updates.filter((u) => u.completion).at(-1)?.completion
  return (
    <Link
      {...tab}
      to={detail(i)}
      className="block min-w-0 overflow-hidden rounded-xl border bg-card shadow-card transition hover:-translate-y-0.5 hover:shadow-md [overflow-wrap:anywhere]"
    >
      <div className="flex h-40 bg-muted">
        {[i.imageUrl ?? '', done(i) && after].map(
          (src, n) =>
            typeof src === 'string' && (
              <ComplaintPhoto
                variant="card"
                key={n}
                src={src}
                thumbnailSrc={n === 0 ? i.thumbnailUrl : undefined}
                alt={n ? 'After repair' : i.title}
                loading="lazy"
                className="flex-1 min-w-0 h-full object-cover"
              />
            ),
        )}
      </div>
      <div className="space-y-2 p-4 text-sm">
        <div className="flex items-center justify-between gap-1 text-xs text-muted-foreground">
          <strong>{i.ticketCode}</strong>
          {date(i.createdAtMs)} <ArrowUpRight size={15} />
        </div>
        <h3
          className="font-bold text-base min-h-12 line-clamp-2"
          title={i.title}
        >
          {i.title}
        </h3>
        <p className="text-xs text-muted-foreground">{i.authorName}</p>
        {done(i) && <p className="whitespace-pre-wrap">{i.description}</p>}
        <Badges issue={i} />
        <div className="flex gap-1 items-center">
          <MapPin size={15} className="shrink-0" />
          {i.locality}
        </div>
        <div className="flex gap-1 items-center">
          <Users size={15} />
          {i.affectedCount} affected
        </div>
        <p className="text-xs text-muted-foreground">
          {i.category} ·{' '}
          {i.demo
            ? 'Demo AI · ' + i.demo.detection
            : 'Rules · ' + (i.classification?.detection ?? i.category)}
        </p>
        {i.priority === 'medium' && (
          <p className="text-xs">Legacy Medium · {i.rank!.band} queue</p>
        )}
        {done(i) && (
          <div className="border-t pt-2 text-xs space-y-1">
            <b>
              Completed {date(completedAt(i))} · Original priority{' '}
              {i.originalPriority}
            </b>
            <p>{i.department}</p>
            <p>
              {i.updates.filter((u) => u.status === 'completed').at(-1)?.detail}
            </p>
          </div>
        )}
      </div>
    </Link>
  )
}
export function Tickets({ items }: { items: CivicIssue[] }) {
  return items.length ? (
    <div className="grid sm:grid-cols-2 lg:grid-cols-3 gap-4">
      {items.map((i) => (
        <Ticket key={i.id} issue={i} />
      ))}
    </div>
  ) : (
    <p className="p-5 text-sm rounded-xl bg-card">No matching complaints.</p>
  )
}
