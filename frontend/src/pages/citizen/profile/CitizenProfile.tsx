import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import {
  ArrowLeft,
  CalendarDays,
  Clock3,
  MapPin,
  Pencil,
  Users,
} from 'lucide-react'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import type { CitizenAccount } from '@/types/issue'
import { Affected } from './Affected'
import { Editor } from './Editor'
import { Following } from './Following'
import { Reports } from './Reports'
import { Follow, Notice, pill } from './Controls'
import { dateLabel, useProfileRead, type Report } from './data'

const tabs = [
  { key: 'reports', label: 'My Reports', to: '/profile' },
  { key: 'affected', label: 'Affected By', to: '/profile/affected' },
  { key: 'following', label: 'Following', to: '/profile/following' },
] as const
export type ProfileSection = (typeof tabs)[number]['key']

function Header({
  account,
  own,
  back,
}: {
  account: CitizenAccount
  own: boolean
  back: boolean
}) {
  const navigate = useNavigate()
  const [editing, edit] = useState(false)
  const [saved, confirm] = useState(false)
  const place = [
    ...new Set([account.locality, account.city].filter(Boolean)),
  ].join(', ')
  const joined = account.joinedLabel?.replace(/^Joined /, '')
  return (
    <>
      <div className="relative h-28 bg-muted sm:h-32 lg:h-36">
        <img
          src="/profile-skyline.svg"
          className="size-full object-cover object-[65%_center]"
          alt=""
        />
        {back && (
          <button
            className="absolute top-3 left-4 rounded-full bg-card/90 p-2 shadow-sm"
            onClick={() => navigate(-1)}
            aria-label="Go back"
          >
            <ArrowLeft size={18} />
          </button>
        )}
      </div>
      <div className="px-4 [overflow-wrap:anywhere] sm:px-6">
        <div className="relative -mt-10 flex items-end justify-between gap-2 sm:-mt-12">
          <UserAvatar
            src={account.avatar}
            name={account.name}
            size="lg"
            className="size-20 text-2xl shadow-sm ring-4 ring-white sm:size-24"
          />
          {own ? (
            <button
              className={pill}
              disabled={editing}
              onClick={() => {
                edit(true)
                confirm(false)
              }}
            >
              <Pencil size={14} />
              Edit Profile
            </button>
          ) : (
            <Follow handle={account.handle} />
          )}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-x-2.5 gap-y-1">
          <h1 className="text-[22px] font-extrabold leading-tight tracking-tight">
            {account.name}
          </h1>
          {account.demo && (
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium">
              Demo profile
            </span>
          )}
        </div>
        <p className="text-sm text-muted-foreground">@{account.handle}</p>
        {account.bio && (
          <p className="mt-2 whitespace-pre-wrap text-sm leading-relaxed">
            {account.bio}
          </p>
        )}
        <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground">
          {place && (
            <span className="inline-flex items-center gap-1">
              <MapPin size={14} className="text-primary" />
              {place}
            </span>
          )}
          {joined && (
            <span className="inline-flex items-center gap-1">
              <CalendarDays size={14} className="text-primary" />
              Joined{' '}
              {/^\d{4}-\d{2}-\d{2}$/.test(joined)
                ? dateLabel(joined, false)
                : joined}
            </span>
          )}
          {account.followers != null && (
            <span>
              {account.followers}{' '}
              {account.followers === 1 ? 'follower' : 'followers'}
            </span>
          )}
        </div>
        {editing && (
          <Editor
            close={(ok) => {
              edit(false)
              confirm(ok)
            }}
          />
        )}
        {saved && (
          <p role="status" className="mt-2 text-xs font-semibold text-primary">
            Profile saved.
          </p>
        )}
      </div>
    </>
  )
}

function Impact({ rows, following }: { rows: Report[]; following?: number }) {
  const resolved = rows.filter((r) => r.status === 'resolved').length
  const reactions = rows.reduce((n, r) => n + r.affectedCount, 0)
  const most = rows.reduce<Report | undefined>(
    (best, r) => (!best || r.affectedCount > best.affectedCount ? r : best),
    undefined,
  )
  const latest = rows.reduce<Report | undefined>(
    (best, r) => (!best || r.createdAtMs > best.createdAtMs ? r : best),
    undefined,
  )
  const metrics = [
    ['Reports', rows.length, 'Total reports'],
    ['Active', rows.length - resolved, 'Active complaints'],
    ['Resolved', resolved, 'Resolved complaints'],
    ['Reactions', reactions, 'Community reactions'],
    ['Following', following, 'Following'],
  ] as const
  return (
    <section className="mt-4 px-3 sm:px-6" aria-label="Community impact">
      <dl className="grid grid-cols-5 divide-x border-t py-3">
        {metrics.map(([label, value, title]) => (
          <div
            key={label}
            className="flex flex-col-reverse items-center gap-1"
            title={title}
          >
            <dt className="text-[10px] font-medium text-muted-foreground min-[400px]:text-xs">
              {label}
            </dt>
            <dd className="text-lg leading-5 font-bold tracking-tight tabular-nums">
              {value?.toLocaleString('en-IN') ?? '—'}
            </dd>
          </div>
        ))}
      </dl>
      {latest && (
        <div className="mb-2 grid gap-2 rounded-xl bg-muted/70 px-3.5 py-3 text-xs sm:px-4">
          {!!most?.affectedCount && (
            <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5 min-[500px]:grid-cols-[8rem_1fr_auto]">
              <span className="inline-flex items-center gap-1.5 font-semibold">
                <Users size={15} className="text-primary" />
                Most supported
              </span>
              <span
                className="min-w-0 truncate max-[499px]:order-last max-[499px]:col-span-2"
                title={most.title}
              >
                {most.title}
              </span>
              <span className="font-semibold">
                {most.affectedCount} affected
              </span>
            </div>
          )}
          <div className="grid min-w-0 grid-cols-[1fr_auto] items-center gap-x-2 gap-y-0.5 min-[500px]:grid-cols-[8rem_1fr_auto]">
            <span className="inline-flex items-center gap-1.5 font-semibold">
              <Clock3 size={15} className="text-primary" />
              Latest report
            </span>
            <span
              className="min-w-0 truncate max-[499px]:order-last max-[499px]:col-span-2"
              title={latest.title}
            >
              {latest.id === most?.id && reactions
                ? latest.ticketCode
                : latest.title}
            </span>
            <time>{dateLabel(latest.createdAtMs, false)}</time>
          </div>
        </div>
      )}
    </section>
  )
}

export default function CitizenProfile({
  account,
  section = 'reports',
  back = false,
}: {
  account: CitizenAccount
  section?: ProfileSection
  back?: boolean
}) {
  const { me, issues, hasMore, followingHandles } = useCivicFeed()
  const own = account.id === me.id
  const impact = own && section === 'affected'
  const known = new Map(
    issues
      .filter((i) =>
        own
          ? i.isMine
          : i.authorHandle.replace(/^@/, '') === account.handle &&
            i.isPublic !== false,
      )
      .map((i) => [i.id, i]),
  )
  // Small profiles already have the complete feed. Large ones use a lightweight
  // index so filters, totals and ordering cover every visible report.
  const path =
    hasMore || impact
      ? 'profiles/' + account.id + '/reports' + (impact ? '?impact=true' : '')
      : ''
  const index = useProfileRead<Report[]>(path)
  const rows = path ? index.data : [...known.values()]
  const stats = hasMore ? rows : [...known.values()]
  const notice = index.error ? (
    <Notice retry={index.retry}>Unable to load profile reports.</Notice>
  ) : (
    <Notice>Loading reports…</Notice>
  )
  return (
    <div className="min-w-0 bg-card">
      <Header account={account} own={own} back={back} />
      {stats ? (
        <Impact
          rows={stats}
          following={
            account.following ?? (own ? followingHandles.length : undefined)
          }
        />
      ) : (
        notice
      )}
      {own ? (
        <nav
          className="mt-1 grid grid-cols-3 border-b"
          aria-label="Profile sections"
        >
          {tabs.map((tab) => (
            <Link
              key={tab.key}
              to={tab.to}
              aria-current={section === tab.key ? 'page' : undefined}
              className={
                'relative py-3 text-center text-xs transition-colors hover:bg-muted/60 sm:text-sm ' +
                (section === tab.key
                  ? 'font-bold text-secondary'
                  : 'font-medium text-muted-foreground')
              }
            >
              {tab.label}
              {section === tab.key && (
                <span className="absolute inset-x-1/4 bottom-0 h-[3px] rounded-full bg-primary" />
              )}
            </Link>
          ))}
        </nav>
      ) : (
        <h2 className="border-b px-5 py-3 text-sm font-bold">
          Reports by {account.name}
        </h2>
      )}
      {section === 'following' ? (
        <Following />
      ) : !rows ? (
        stats && notice
      ) : impact ? (
        <Affected reports={rows} />
      ) : (
        <Reports reports={rows} author={account.id} known={known} />
      )}
    </div>
  )
}
