import { useEffect, useState } from 'react'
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
import { api } from '@/utils/api'
import { FeedEnd, useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
import { done, duration, levels, order, tab, detail, Badges } from './records'

function Summary({ labels, values }: { labels: string[]; values: number[] }) {
  const icons = [
    ClipboardList,
    AlertCircle,
    AlertTriangle,
    ClipboardList,
    AlertCircle,
  ]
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
    setFiltered,
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    addComment,
  } = useCivicFeed()
  const [view, setView] = useState('All Complaints')
  useEffect(() => {
    setFiltered(view !== 'All Complaints')
    return () => setFiltered(false)
  }, [view, setFiltered])
  const feed = issues
    .filter(views[view])
    .sort(
      view === 'Recently Submitted'
        ? (a, b) => b.createdAtMs - a.createdAtMs || b.id.localeCompare(a.id)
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
      <FeedEnd />
      <div className="border-t border-border bg-background p-4 lg:hidden">
        <RightPanelSections compact />
      </div>
    </div>
  )
}

type Statistics = {
  handled: number
  solved: number
  progress: number
  pending: number
  awaiting: number
  confirmed: number
  averageHours: number | null
}
let lastStats: { id: string; revision: number; values: Statistics } | undefined
export function AuthorityProfile() {
  const { authority, me, revision } = useCivicFeed()
  const a = authority!
  const [stats, setStats] = useState<Statistics | undefined>(() =>
    lastStats?.id === me.id && lastStats.revision === revision
      ? lastStats.values
      : undefined,
  )
  const [failed, fail] = useState(false)
  const [retry, request] = useState(0)
  useEffect(() => {
    let live = true
    if (lastStats?.id === me.id && lastStats.revision === revision) {
      setStats(lastStats.values)
      return
    }
    api<Statistics>('authority/stats')
      .then((data) => {
        if (live) {
          lastStats = { id: me.id, revision, values: data }
          setStats(data)
          fail(false)
        }
      })
      .catch(() => {
        if (live) fail(true)
      })
    return () => {
      live = false
    }
  }, [me.id, revision, retry])
  return (
    <div className="space-y-5">
      <Card className="p-6 space-y-2">
        <UserAvatar name={me.name} src={me.avatar} className="size-20" />
        <h1 className="text-2xl font-bold">{me.name}</h1>
        <p className="break-words">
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
      {failed && (
        <Button onClick={() => request((n) => n + 1)}>
          Could not refresh statistics. Retry
        </Button>
      )}
      {stats ? (
        <>
          <Summary
            labels={[
              'Total complaints handled',
              'Issues solved',
              'In progress',
              'Pending complaints',
              'Awaiting citizen confirmation',
            ]}
            values={[
              stats.handled,
              stats.solved,
              stats.progress,
              stats.pending,
              stats.awaiting,
            ]}
          />
          <Card className="p-5">
            Average time from submission to completed work ·{' '}
            <b>
              {stats.averageHours === null
                ? 'No completed work yet'
                : duration(stats.averageHours)}
            </b>
            <p>{stats.confirmed} confirmed by citizens</p>
          </Card>
        </>
      ) : (
        !failed && <p role="status">Loading statistics…</p>
      )}
    </div>
  )
}
