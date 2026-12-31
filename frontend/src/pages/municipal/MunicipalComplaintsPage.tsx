import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { FeedEnd, useCivicFeed } from '@/hooks/useCivicFeed'
import type { CivicIssue } from '@/types/issue'
import {
  levels,
  localityKey,
  done,
  stages,
  completedAt,
  date,
  field,
  order,
  Tickets,
} from './records'

function exportRecords(rows: CivicIssue[]) {
  const values = [
    [
      'ID',
      'Category',
      'Department',
      'Priority',
      'Queue',
      'Status',
      'Submitted',
      'Completed',
      'Affected',
    ],
    ...rows.map((i) => [
      i.ticketCode,
      i.category,
      i.department,
      i.priority,
      i.rank!.band,
      stages[i.status],
      date(i.createdAtMs),
      done(i) ? date(completedAt(i)) : '',
      i.affectedCount,
    ]),
  ]
  const a = document.createElement('a')
  a.href = URL.createObjectURL(
    new Blob(
      [
        values
          .map((row) =>
            row
              .map((v) => '"' + String(v).replaceAll('"', '""') + '"')
              .join(','),
          )
          .join('\r\n'),
      ],
      { type: 'text/csv' },
    ),
  )
  a.download = 'complaints.csv'
  a.click()
  setTimeout(() => URL.revokeObjectURL(a.href), 1000)
}
export function MunicipalComplaintsPage({
  mode = 'active',
}: {
  mode?: 'active' | 'explore' | 'completed'
}) {
  const { issues, hasMore, setFiltered } = useCivicFeed()
  const [params, updateParams] = useSearchParams()
  const [q, search] = useState('')
  const [area, setArea] = useState(params.get('area'))
  const [filters, set] = useState<Record<string, string>>({})
  const [sort, sortBy] = useState('Highest priority')
  const complete = mode === 'completed'
  const board = mode === 'active'
  const closed = complete || (board && params.has('completed'))
  const status =
    board && closed
      ? params.get('completed') === 'resolved'
        ? stages.resolved
        : stages.awaiting
      : filters.Status
  const base = issues.filter((i) => mode === 'explore' || done(i) === closed)
  const [exporting, setExporting] = useState(false)
  const filtered = Boolean(
    area || q || exporting || Object.values(filters).some(Boolean),
  )
  useEffect(() => {
    if (mode !== 'explore') return
    setFiltered(filtered)
    return () => setFiltered(false)
  }, [filtered, mode, setFiltered])
  function changeFilter(key: string, value: string) {
    if (board && key === 'Status') {
      const next = new URLSearchParams(params)
      if (value === stages.awaiting || value === stages.resolved)
        next.set(
          'completed',
          value === stages.awaiting ? 'awaiting' : 'resolved',
        )
      else next.delete('completed')
      updateParams(next, { replace: true })
      if (closed !== next.has('completed')) {
        set({
          Priority: filters.Priority || '',
          Status: next.has('completed') ? '' : value,
        })
        return
      }
    }
    set({ ...filters, [key]: value })
  }
  const options: Record<string, string[]> = {
    Priority: [...levels],
    Status: complete
      ? [stages.awaiting, stages.resolved]
      : [...new Set(Object.values(stages))],
    Category: [...new Set(base.map((i) => i.category))],
    Department: [...new Set(base.map((i) => i.department))],
    ...(complete
      ? { 'Original priority': ['critical', 'high', 'medium', 'low'] }
      : {}),
  }
  const items = base.filter(
    (i) =>
      (!area || (!done(i) && localityKey(i.locality) === area)) &&
      [
        i.ticketCode,
        i.title,
        i.locality,
        i.authorName,
        i.authorHandle,
        i.category,
      ]
        .join(' ')
        .toLowerCase()
        .includes(q.toLowerCase().trim()) &&
      (!filters.Priority || i.rank!.band === filters.Priority) &&
      (!status || stages[i.status] === status) &&
      (!filters.Category || i.category === filters.Category) &&
      (!filters.Department || i.department === filters.Department) &&
      (!filters['Original priority'] ||
        i.originalPriority === filters['Original priority']) &&
      (!filters.date ||
        new Date(completedAt(i)).toLocaleDateString('sv-SE', {
          timeZone: 'Asia/Kolkata',
        }) === filters.date),
  )
  if (board)
    items.sort((a, b) => {
      switch (sort) {
        case 'Recently submitted':
          return b.createdAtMs - a.createdAtMs
        case 'Oldest complaints':
          return a.createdAtMs - b.createdAtMs
        case 'Most affected citizens':
          return b.affectedCount - a.affectedCount
        case 'Longest pending':
          return b.rank!.hours - a.rank!.hours || a.createdAtMs - b.createdAtMs
        default:
          return (
            levels.indexOf(a.rank!.band) - levels.indexOf(b.rank!.band) ||
            order(a, b)
          )
      }
    })
  if (complete) items.sort((a, b) => completedAt(b) - completedAt(a))
  useEffect(() => {
    if (exporting && !hasMore) {
      if (items.length) exportRecords(items)
      setExporting(false)
    }
  }, [exporting, hasMore, items])
  return (
    <section className="space-y-5">
      <div className="flex items-center justify-between gap-2 flex-wrap">
        <h1 className="text-2xl font-extrabold">
          {board
            ? 'Complaint Management'
            : complete
              ? 'Completed Issues'
              : 'Explore Issues'}
        </h1>
        <Button
          variant="outline"
          disabled={exporting || (!hasMore && !items.length)}
          onClick={() => (hasMore ? setExporting(true) : exportRecords(items))}
        >
          <Download />
          {exporting ? 'Preparing CSV…' : 'Export CSV'}
        </Button>
      </div>
      <input
        type="search"
        className={field + ' w-full'}
        placeholder="Search ID, title, locality, citizen or category"
        aria-label="Search complaints"
        value={q}
        onChange={(e) => search(e.target.value)}
      />
      <div className="flex flex-wrap gap-2 items-center">
        {Object.entries(options).map(([k, values]) => (
          <select
            className={field + ' flex-1 basis-36 capitalize'}
            key={k}
            aria-label={k}
            value={(k === 'Status' ? status : filters[k]) ?? ''}
            onChange={(e) => changeFilter(k, e.target.value)}
          >
            <option value="">
              {board && k === 'Priority' ? 'All Complaints' : k}
            </option>
            {values.map((v) => (
              <option key={v} value={v}>
                {v.charAt(0).toUpperCase() + v.slice(1)}
              </option>
            ))}
          </select>
        ))}
        {board && (
          <select
            className={field + ' flex-1 basis-44'}
            aria-label="Sort complaints"
            value={sort}
            onChange={(e) => sortBy(e.target.value)}
          >
            {[
              'Highest priority',
              'Recently submitted',
              'Oldest complaints',
              'Most affected citizens',
              'Longest pending',
            ].map((s) => (
              <option key={s}>{s}</option>
            ))}
          </select>
        )}
        {complete && (
          <label className="text-sm">
            Completion date{' '}
            <input
              type="date"
              className={field}
              value={filters.date ?? ''}
              onChange={(e) => set({ ...filters, date: e.target.value })}
            />
          </label>
        )}
        <Button
          variant="ghost"
          onClick={() => {
            setArea(null)
            updateParams({}, { replace: true })
            search('')
            set({})
            sortBy('Highest priority')
          }}
        >
          Clear
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {items.length} complaints{' '}
        {hasMore &&
          (mode === 'explore' && !filtered ? 'loaded' : '· Loading more…')}{' '}
        {area && '· Active in ' + area}
      </p>
      <Tickets items={items} />
      {mode === 'explore' && <FeedEnd />}
    </section>
  )
}
