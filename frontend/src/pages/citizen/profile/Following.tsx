import { useState } from 'react'
import { Link } from 'react-router-dom'
import { UserAvatar } from '@/components/common/UserAvatar'
import { useCivicFeed } from '@/hooks/useCivicFeed'
import { Follow, SearchField, More, Notice } from './Controls'
import { useLimit } from './data'

export function Following() {
  const { accounts, followingHandles } = useCivicFeed()
  const [query, search] = useState('')
  const term = query.trim().toLowerCase()
  const { limit, more } = useLimit(term, 20)
  const handles = new Set(followingHandles)
  const matches = accounts
    .filter(
      (p) =>
        handles.has(p.handle) &&
        [p.name, '@' + p.handle, p.locality, p.bio].some((v) =>
          v.toLowerCase().includes(term),
        ),
    )
    .sort((a, b) => a.name.localeCompare(b.name))
  return (
    <>
      <div className="border-b px-4 py-3 sm:px-5">
        <SearchField
          label="Search people you follow"
          value={query}
          onChange={search}
        />
      </div>
      {!matches.length && (
        <Notice>
          {term
            ? 'Nobody you follow matches this search.'
            : 'Follow people from the community feed to see them here.'}
        </Notice>
      )}
      <ul className="divide-y">
        {matches.slice(0, limit).map((person) => (
          <li
            key={person.id}
            className="flex items-start gap-3 px-4 py-4 transition-colors hover:bg-muted/40 sm:px-5"
          >
            <UserAvatar
              src={person.avatar}
              name={person.name}
              className="size-11"
            />
            <div className="min-w-0 flex-1">
              <div className="flex flex-wrap items-baseline gap-x-2">
                <strong className="text-sm">{person.name}</strong>
                <span className="text-xs text-muted-foreground">
                  @{person.handle}
                </span>
              </div>
              {person.locality && (
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {person.locality}
                </p>
              )}
              {person.bio && <p className="mt-1 text-sm">{person.bio}</p>}
              <Link
                to={'/users/' + person.handle}
                className="mt-2 inline-block text-xs font-semibold text-primary hover:underline"
              >
                View Profile
              </Link>
            </div>
            <Follow handle={person.handle} />
          </li>
        ))}
      </ul>
      {limit < matches.length && <More onClick={more} />}
    </>
  )
}
