import { useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { Download } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useCivicFeed } from '@/hooks/useCivicFeed'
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
  Ticket,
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
  const { issues } = useCivicFeed()
  const [params] = useSearchParams()
  const [q, search] = useState('')
  const [area, setArea] = useState(params.get('area'))
  const [filters, set] = useState<Record<string, string>>({})
  const complete = mode === 'completed'
  const board = mode === 'active'
  const base = issues.filter((i) => mode === 'explore' || done(i) === complete)
  const options: Record<string, string[]> = {
    Priority: [...levels],
    Status: board
      ? ['Submitted', 'Viewed', 'In Progress', 'Reopened']
      : complete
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
      (!filters.Status || stages[i.status] === filters.Status) &&
      (!filters.Category || i.category === filters.Category) &&
      (!filters.Department || i.department === filters.Department) &&
      (!filters['Original priority'] ||
        i.originalPriority === filters['Original priority']) &&
      (!filters.date ||
        new Date(completedAt(i)).toLocaleDateString('sv-SE', {
          timeZone: 'Asia/Kolkata',
        }) === filters.date),
  )
  if (complete) items.sort((a, b) => completedAt(b) - completedAt(a))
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
          disabled={!items.length}
          onClick={() => exportRecords(items)}
        >
          <Download />
          Export CSV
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
            value={filters[k] ?? ''}
            onChange={(e) => set({ ...filters, [k]: e.target.value })}
          >
            <option value="">{k}</option>
            {values.map((v) => (
              <option key={v}>{v}</option>
            ))}
          </select>
        ))}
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
            search('')
            set({})
          }}
        >
          Clear
        </Button>
      </div>
      <p className="text-sm text-muted-foreground">
        {items.length} complaints {area && '· Active in ' + area}
        {board &&
          '· Ranked within each queue by severity, risk, affected residents, age and nearby facilities.'}
      </p>
      {board ? (
        <div className="grid lg:grid-cols-3 gap-4">
          {levels.map((level) => {
            const list = items.filter((i) => i.rank!.band === level).sort(order)
            return (
              <section key={level} className="min-w-0 space-y-3">
                <h2 className="flex gap-2 items-center uppercase font-bold text-sm">
                  <span
                    className={
                      'size-2 rounded-full ' +
                      (level === 'critical'
                        ? 'bg-red-500'
                        : level === 'high'
                          ? 'bg-amber-500'
                          : 'bg-emerald-600')
                    }
                  />
                  {level} priority{' '}
                  <span className="rounded-full bg-card px-2">
                    {list.length}
                  </span>
                </h2>
                <div className="grid gap-4 sm:grid-cols-2 lg:flex lg:flex-col lg:[&>a]:shrink-0 lg:max-h-[calc(100dvh-18rem)] lg:min-h-72 lg:overflow-y-auto p-1">
                  {list.map((i) => (
                    <Ticket key={i.id} issue={i} />
                  ))}
                  {!list.length && (
                    <p className="bg-card p-5 rounded-xl text-sm">
                      No {level} priority complaints match these filters.
                    </p>
                  )}
                </div>
              </section>
            )
          })}
        </div>
      ) : (
        <Tickets items={items} />
      )}
    </section>
  )
}
