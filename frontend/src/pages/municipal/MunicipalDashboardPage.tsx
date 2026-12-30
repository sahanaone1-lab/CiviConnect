import { useState } from 'react'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { RightPanelSections } from '@/components/layout/RightPanel'
import { Button } from '@/components/ui/button'
import { Link } from 'react-router-dom'
import {
  ClipboardList,
  AlertCircle,
  AlertTriangle,
  History,
  SlidersHorizontal,
} from 'lucide-react'
import { StatCard } from '@/components/common/StatCard'
import { UserAvatar } from '@/components/common/UserAvatar'
import { Card } from '@/components/ui/card'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
import {
  completedAt,
  done,
  duration,
  levels,
  order,
  tab,
  detail,
  Badges,
} from './records'

function Summary({ labels, values }: { labels: string[]; values: number[] }) {
  const icons = [ClipboardList, AlertCircle, AlertTriangle]
  return (
    <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
      {labels.map((label, n) => (
        <StatCard
          key={label}
          label={label}
          value={String(values[n])}
          icon={icons[n]}
        />
      ))}
    </div>
  )
}
const views: Record<string, (i: CivicIssue) => boolean> = {
  'All Complaints': () => true,
  'Critical Issues': (i) => i.rank!.band === 'critical',
  'High Priority Issues': (i) => i.rank!.band === 'high',
  'Low Priority Issues': (i) => i.rank!.band === 'low',
  'Recently Submitted': () => true,
  'In Progress': (i) => i.status === 'in_progress',
  'Awaiting Confirmation': (i) => i.status === 'awaiting',
  'Resolved Issues': (i) => i.status === 'resolved',
  Bookmarked: (i) => i.isBookmarked,
}

function feedOrder(a: CivicIssue, b: CivicIssue) {
  return (
    levels.indexOf(a.rank!.band) - levels.indexOf(b.rank!.band) ||
    Number(done(a)) - Number(done(b)) ||
    order(a, b)
  )
}

function PostActions({ issue: i }: { issue: CivicIssue }) {
  const { mutate } = useCivicFeed()
  const [busy, setBusy] = useState(false)
  const next =
    i.status === 'verified'
      ? 'in_progress'
      : !done(i) && i.status !== 'in_progress'
        ? 'verified'
        : null
  const detection = i.demo?.detection ?? i.classification?.detection
  async function advance() {
    if (!next || busy) return
    setBusy(true)
    try {
      await mutate('reports/' + i.id, { kind: 'status', status: next })
    } finally {
      setBusy(false)
    }
  }
  return (
    <div className="space-y-2 text-xs">
      <div className="flex flex-wrap gap-x-2 gap-y-1 items-center text-muted-foreground">
        <span>{i.ticketCode}</span> · <span>{i.category}</span>
        {detection && (
          <span>
            · {i.demo ? 'Demo AI' : 'Rules'} · {detection}
          </span>
        )}
      </div>
      <div className="flex flex-wrap items-center gap-2">
        <Badges issue={i} />
        <div className="ml-auto flex items-center gap-2">
          <Link
            {...tab}
            to={detail(i)}
            title="View complaint details and timeline"
            className="inline-flex items-center gap-1 rounded-full font-semibold text-primary hover:underline"
          >
            <History size={14} />
            View Details
          </Link>
          {next && (
            <Button
              size="sm"
              variant="outline"
              className="rounded-full"
              disabled={busy}
              onClick={advance}
            >
              {next === 'verified' ? 'Mark as Viewed' : 'Start Work'}
            </Button>
          )}
        </div>
      </div>
    </div>
  )
}

export function MunicipalDashboardPage() {
  const {
    issues,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
  } = useCivicFeed()
  const [view, setView] = useState('All Complaints')
  const feed = issues
    .filter(views[view])
    .sort(
      view === 'Recently Submitted'
        ? (a, b) => b.createdAtMs - a.createdAtMs || Number(b.id) - Number(a.id)
        : feedOrder,
    )
  return (
    <div className="flex flex-col">
      <header className="sticky top-14 md:top-0 z-20 flex h-14 md:h-16 items-center justify-between gap-2 border-b bg-card/95 px-4 sm:px-5 backdrop-blur-md">
        <h1 className="font-bold text-xl">Home</h1>
        <label className="inline-flex min-w-0 items-center gap-2 rounded-full bg-muted px-3 py-2 text-sm font-semibold">
          <SlidersHorizontal size={15} className="shrink-0 text-primary" />
          <select
            aria-label="Filter complaints"
            className="cursor-pointer min-w-0 bg-transparent"
            value={view}
            onChange={(e) => {
              setView(e.target.value)
              window.scrollTo({ top: 0, behavior: 'instant' })
            }}
          >
            {Object.keys(views).map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        </label>
      </header>
      <div>
        {!feed.length && (
          <p className="px-6 py-16 text-center text-sm text-muted-foreground">
            No complaints match this view.
          </p>
        )}
        {feed.map((i) => (
          <IssuePostCard
            key={i.id}
            issue={i}
            showMetadata={false}
            authorityActions={<PostActions issue={i} />}
            onToggleAffected={toggleAffected}
            onToggleBookmark={toggleBookmark}
            onToggleFollow={toggleFollow}
            onShare={incrementShare}
            onAddComment={addComment}
            onOpenDetails={(issue) =>
              window.open(detail(issue), '_blank', 'noopener,noreferrer')
            }
          />
        ))}
      </div>
      <div className="border-t border-border bg-background p-4 lg:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}

export function AuthorityProfile() {
  const { issues, authority, me } = useCivicFeed()
  const a = authority!
  const handled = issues.filter((i) =>
    i.updates.some((u) => u.actorId === me.id && u.id !== 'start'),
  )
  const resolved = handled.filter(
    (i) =>
      done(i) &&
      i.updates.filter((u) => u.status === 'awaiting').at(-1)?.actorId ===
        me.id,
  )
  const avg =
    resolved.reduce((total, i) => total + completedAt(i) - i.createdAtMs, 0) /
    resolved.length
  return (
    <div className="space-y-5">
      <Card className="p-6 space-y-2">
        <UserAvatar name={me.name} src={me.avatar} className="size-20" />
        <h1 className="text-2xl font-bold">{me.name}</h1>
        <p>
          @{me.handle} · ID {me.id} ·{' '}
          {a.supervisor ? 'Municipal supervisor' : 'Department officer'}
        </p>
        <p>
          {a.department === '*' ? 'All departments' : a.department} ·{' '}
          {a.jurisdiction}
        </p>
        <p>{a.contact}</p>
        <p>{me.bio}</p>
        {me.demo && <p>Fictional demo account</p>}
      </Card>
      <Summary
        labels={[
          'Complaints handled',
          'Currently in progress',
          'Work completed',
        ]}
        values={[
          handled.length,
          handled.filter((i) => i.status === 'in_progress').length,
          resolved.length,
        ]}
      />
      <Card className="p-5">
        Average time from submission to completed work ·{' '}
        <b>
          {resolved.length ? duration(avg / 3600000) : 'No completed work yet'}
        </b>
        <p>
          {resolved.filter((i) => i.status === 'resolved').length} confirmed by
          citizens
        </p>
      </Card>
    </div>
  )
}
