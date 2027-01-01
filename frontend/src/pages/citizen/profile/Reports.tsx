import { useState } from 'react'
import { Link } from 'react-router-dom'
import { IssuePostCard } from '@/components/feed/IssuePostCard'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
import { useLimit, useProfileRead, type Report } from './data'
import { More, Notice, Sort } from './Controls'

const size = 8
const groups = ['All', 'Pending', 'In Progress', 'Resolved']
function group(report: Report) {
  return report.status === 'resolved'
    ? 'Resolved'
    : report.status === 'in_progress'
      ? 'In Progress'
      : 'Pending'
}

function Page({
  rows,
  author,
  known,
}: {
  rows: Report[]
  author: string
  known: Map<string, CivicIssue>
}) {
  const {
    toggleAffected,
    toggleBookmark,
    toggleFollow,
    incrementShare,
    withComments,
    me,
  } = useCivicFeed()
  const missing = rows.filter((row) => !known.has(row.id)).map((row) => row.id)
  const { data, error, retry } = useProfileRead<{
    issues: CivicIssue[]
    me: { id: string }
  }>(
    missing.length
      ? 'state?subset=author&author=' +
          author +
          '&report_ids=' +
          missing.sort().join(',')
      : '',
  )
  const loaded = new Map<string, CivicIssue>()
  if (data?.me.id === me.id)
    for (const item of data.issues) loaded.set(item.id, withComments(item))
  return (
    <>
      {rows.map((row) => {
        const issue = known.get(row.id) ?? loaded.get(row.id)
        return (
          issue && (
            <IssuePostCard
              key={issue.id}
              issue={issue}
              showTicket={!issue.isMine}
              onToggleAffected={toggleAffected}
              onToggleBookmark={toggleBookmark}
              onToggleFollow={toggleFollow}
              onShare={incrementShare}
            />
          )
        )
      })}
      {error ? (
        <Notice retry={retry}>Unable to load reports.</Notice>
      ) : (
        missing.length > 0 && !data && <Notice>Loading reports…</Notice>
      )}
    </>
  )
}

export function Reports({
  reports,
  author,
  known,
}: {
  reports: Report[]
  author: string
  known: Map<string, CivicIssue>
}) {
  const { me } = useCivicFeed()
  const [filter, setFilter] = useState('All')
  const [sort, setSort] = useState('Newest')
  const { limit, more } = useLimit(filter + sort, size)
  const rows = reports
    .filter((r) => filter === 'All' || group(r) === filter)
    .sort((a, b) => {
      if (sort === 'Oldest') return a.createdAtMs - b.createdAtMs
      if (sort === 'Most affected' && a.affectedCount !== b.affectedCount)
        return b.affectedCount - a.affectedCount
      return b.createdAtMs - a.createdAtMs
    })
  if (!reports.length)
    return (
      <Notice>
        {author === me.id ? (
          <>
            No reports yet.{' '}
            <Link className="underline" to="/report">
              Report a local issue
            </Link>
          </>
        ) : (
          'No public reports yet.'
        )}
      </Notice>
    )
  return (
    <>
      <div className="flex flex-wrap items-center justify-between gap-2 border-b bg-card px-4 py-3 sm:px-5">
        <div
          className="flex flex-wrap gap-1"
          role="group"
          aria-label="Filter reports"
        >
          {groups.map((g) => (
            <button
              key={g}
              aria-pressed={filter === g}
              onClick={() => setFilter(g)}
              className={
                'rounded-full px-2.5 py-2 text-xs font-semibold transition-colors sm:px-3 ' +
                (filter === g
                  ? 'bg-secondary text-white'
                  : 'text-muted-foreground hover:bg-muted')
              }
            >
              {g}
            </button>
          ))}
        </div>
        <Sort
          options={['Newest', 'Oldest', 'Most affected']}
          value={sort}
          onChange={setSort}
        />
      </div>
      {!rows.length && (
        <Notice>
          No reports with this status.{' '}
          <button className="underline" onClick={() => setFilter('All')}>
            Show all
          </button>
        </Notice>
      )}
      {Array.from(
        { length: Math.ceil(Math.min(limit, rows.length) / size) },
        (_, n) => (
          <Page
            key={n}
            rows={rows.slice(n * size, (n + 1) * size)}
            author={author}
            known={known}
          />
        ),
      )}
      {rows.length > limit && <More onClick={more} />}
    </>
  )
}
