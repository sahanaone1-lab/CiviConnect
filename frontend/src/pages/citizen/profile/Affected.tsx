import { useEffect, useId, useState } from 'react'
import { ChevronDown, Clock3, MapPin } from 'lucide-react'
import { Link } from 'react-router-dom'
import { ComplaintPhoto } from '@/components/feed/ComplaintPhoto'
import { StatusPill } from '@/components/feed/StatusPill'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CitizenAccount } from '@/types/issue'
import {
  dateLabel,
  useLimit,
  useProfileRead,
  type Reaction,
  type Report,
} from './data'
import { More, Notice, SearchField, Sort } from './Controls'

type Directory = Map<string, CitizenAccount>
const orders = ['Most Affected', 'Recently Affected', 'Recently Reported']
const latest = (r: Report) => Date.parse(r.recent?.[0]?.created_at ?? '') || 0
const nameMatches = (p: CitizenAccount | undefined, term: string) =>
  p && [p.name, '@' + p.handle].some((v) => v.toLowerCase().includes(term))

function Members({
  id,
  people,
  offset = 0,
}: {
  id: string
  people: Directory
  offset?: number
}) {
  const [next, expand] = useState(false)
  const { data, error, retry } = useProfileRead<{
    items: Reaction[]
    hasMore: boolean
  }>('profile/affected/' + id + '?offset=' + offset)
  if (error)
    return <Notice retry={retry}>Unable to load affected citizens.</Notice>
  if (!data) return <Notice>Loading affected citizens…</Notice>
  return (
    <>
      <ul className="divide-y">
        {data.items.map((r) => {
          const p = people.get(r.user_id)
          return (
            <li key={r.user_id} className="flex items-center gap-2.5 py-3">
              <UserAvatar name={p?.name ?? 'Citizen'} src={p?.avatar} />
              <div className="min-w-0 flex-1">
                <div className="flex flex-wrap items-baseline gap-x-1.5">
                  <strong className="text-sm">
                    {p?.name ?? 'Profile unavailable'}
                  </strong>
                  {p && (
                    <span className="text-xs text-muted-foreground">
                      @{p.handle}
                    </span>
                  )}
                </div>
                <time
                  className="text-xs text-muted-foreground"
                  dateTime={r.created_at}
                >
                  {dateLabel(r.created_at)} IST
                </time>
              </div>
              {p && (
                <Link
                  className="shrink-0 text-xs font-semibold text-primary hover:underline"
                  to={'/users/' + p.handle}
                >
                  View Profile
                </Link>
              )}
            </li>
          )
        })}
      </ul>
      {data.hasMore &&
        (next ? (
          <Members
            id={id}
            people={people}
            offset={offset + data.items.length}
          />
        ) : (
          <More onClick={() => expand(true)} />
        ))}
    </>
  )
}

function Group({ report: r, people }: { report: Report; people: Directory }) {
  const [open, toggle] = useState(false)
  const [mounted, mount] = useState(false)
  const panel = useId()
  useEffect(() => {
    if (open || !mounted) return
    const timer = setTimeout(() => mount(false), 220)
    return () => clearTimeout(timer)
  }, [mounted, open])
  const preview = (r.recent ?? []).flatMap((a) => people.get(a.user_id) ?? [])
  const names = preview.slice(0, 2).map((p) => p.name)
  const rest = r.affectedCount - names.length
  return (
    <article className="px-4 py-4 sm:px-5">
      <div className="flex gap-3 sm:gap-4">
        <div className="h-20 w-24 shrink-0 overflow-hidden bg-muted sm:h-24 sm:w-32">
          <ComplaintPhoto
            src={r.imageUrl ?? ''}
            thumbnailSrc={r.thumbnailUrl}
            variant="card"
            alt={r.title}
            className="size-full object-cover"
          />
        </div>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center justify-between gap-1.5">
            <span className="font-mono text-xs font-semibold text-primary">
              {r.ticketCode}
            </span>
            <StatusPill status={r.status} />
          </div>
          <h3 className="my-1 text-[15px] font-bold leading-snug sm:text-base">
            {r.title}
          </h3>
          <p className="flex items-start gap-1 text-xs text-muted-foreground">
            <MapPin className="size-3.5 shrink-0" />
            {r.locality || 'Location unavailable'}
          </p>
        </div>
      </div>
      <div className="mt-3 flex flex-wrap items-center justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 items-center gap-3">
          <div className="flex -space-x-2">
            {preview.map((p) => (
              <UserAvatar
                key={p.id}
                src={p.avatar}
                name={p.name}
                size="sm"
                className="ring-2 ring-card"
              />
            ))}
          </div>
          <div className="min-w-0 text-xs">
            <strong className="text-sm">
              {r.affectedCount} {r.affectedCount === 1 ? 'citizen' : 'citizens'}{' '}
              affected
            </strong>
            {names.length > 0 && (
              <p className="text-muted-foreground">
                {names.join(rest ? ', ' : ' and ')}
                {rest > 0 &&
                  ' and ' + rest + (rest === 1 ? ' other' : ' others')}
              </p>
            )}
          </div>
        </div>
        {r.recent?.[0] && (
          <time
            dateTime={r.recent[0].created_at}
            className="inline-flex items-center gap-1 text-xs text-muted-foreground"
          >
            <Clock3 size={13} />
            Latest · {dateLabel(r.recent[0].created_at)} IST
          </time>
        )}
      </div>
      <button
        className="mt-3 inline-flex items-center gap-1.5 text-xs font-bold text-primary hover:underline"
        aria-controls={panel}
        aria-expanded={open}
        onClick={() => {
          mount(true)
          toggle(!open)
        }}
      >
        {open ? 'Hide Affected Citizens' : 'View Affected Citizens'}
        <ChevronDown
          size={15}
          className={'transition-transform ' + (open ? 'rotate-180' : '')}
        />
      </button>
      <div
        id={panel}
        inert={!open}
        aria-hidden={!open}
        className={
          'grid transition-[grid-template-rows,visibility] duration-200 motion-reduce:transition-none ' +
          (open ? 'grid-rows-[1fr] visible' : 'grid-rows-[0fr] invisible')
        }
      >
        <div className="min-h-0 overflow-hidden">
          {mounted && (
            <div className="mt-3 border-t">
              <Members id={r.id} people={people} />
            </div>
          )}
        </div>
      </div>
    </article>
  )
}

export function Affected({ reports }: { reports: Report[] }) {
  const { accounts } = useCivicFeed()
  const [query, search] = useState('')
  const [settled, submit] = useState('')
  const [sort, order] = useState(orders[0])
  const term = query.trim().toLowerCase()
  const { limit, more } = useLimit(term + sort, 10)
  const groups = reports.filter((r) => r.affectedCount > 0)
  const people = new Map(accounts.map((p) => [p.id, p]))
  const remote =
    term &&
    groups.some((r) => r.affectedCount > (r.recent?.length ?? 0)) &&
    accounts.some((p) => nameMatches(p, term))
      ? term
      : ''
  useEffect(() => {
    const timer = setTimeout(() => submit(remote), 250)
    return () => clearTimeout(timer)
  }, [remote])
  const { data, error, retry } = useProfileRead<string[]>(
    remote && remote === settled
      ? 'profile/affected/search?q=' + encodeURIComponent(remote)
      : '',
  )
  const matches = new Set(data)
  const filtered = groups
    .filter(
      (r) =>
        !term ||
        matches.has(r.id) ||
        r.title.toLowerCase().includes(term) ||
        r.ticketCode.toLowerCase().includes(term) ||
        r.recent?.some((a) => nameMatches(people.get(a.user_id), term)),
    )
    .sort((a, b) => {
      if (sort === orders[0] && a.affectedCount !== b.affectedCount)
        return b.affectedCount - a.affectedCount
      if (sort !== orders[2] && latest(a) !== latest(b))
        return latest(b) - latest(a)
      return b.createdAtMs - a.createdAtMs
    })
  if (!groups.length)
    return (
      <Notice>
        When someone marks a report as affected, you’ll see them grouped by
        complaint here.
      </Notice>
    )
  return (
    <>
      <div className="flex flex-col gap-2 border-b px-4 py-3 sm:flex-row sm:items-center sm:px-5">
        <SearchField
          label="Search titles, complaint IDs or names"
          value={query}
          onChange={search}
        />
        <Sort value={sort} options={orders} onChange={order} />
      </div>
      <div className="divide-y">
        {filtered.slice(0, limit).map((r) => (
          <Group key={r.id} report={r} people={people} />
        ))}
      </div>
      {error ? (
        <Notice retry={retry}>Could not search all citizen names.</Notice>
      ) : remote && !data ? (
        <Notice>Searching reactions…</Notice>
      ) : (
        !filtered.length && (
          <Notice>No complaints or citizens match your search.</Notice>
        )
      )}
      {limit < filtered.length && <More onClick={more} />}
    </>
  )
}
