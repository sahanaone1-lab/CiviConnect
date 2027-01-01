import { ChevronDown, Search } from 'lucide-react'
import { useState } from 'react'
import { useCivicFeed } from '@/hooks/useCivicFeed'

export const pill =
  'inline-flex items-center justify-center gap-1.5 rounded-full border border-primary/40 bg-card px-3.5 py-2 text-xs font-semibold text-secondary transition-colors hover:bg-muted disabled:opacity-60'
export const field =
  'w-full min-w-0 rounded-lg border border-input bg-card px-3 py-2 text-sm focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/15'
export function Follow({ handle }: { handle: string }) {
  const { followingHandles, toggleFollowUser } = useCivicFeed()
  const [busy, setBusy] = useState(false)
  const following = followingHandles.includes(handle)
  return (
    <button
      type="button"
      disabled={busy}
      aria-pressed={following}
      className={
        following
          ? pill
          : 'rounded-full bg-secondary px-5 py-2 text-sm font-semibold text-white hover:bg-primary disabled:opacity-60'
      }
      onClick={async () => {
        setBusy(true)
        await toggleFollowUser(handle)
        setBusy(false)
      }}
    >
      {busy ? 'Saving…' : following ? 'Unfollow' : 'Follow'}
    </button>
  )
}

export function SearchField({
  label,
  value,
  onChange,
}: {
  label: string
  value: string
  onChange: (s: string) => void
}) {
  return (
    <div className="relative min-w-0 flex-1">
      <Search
        size={16}
        className="absolute top-1/2 left-3 -translate-y-1/2 text-muted-foreground"
        aria-hidden
      />
      <input
        type="search"
        aria-label={label}
        placeholder={label}
        value={value}
        maxLength={120}
        onChange={(e) => onChange(e.target.value)}
        className={field + ' pl-9'}
      />
    </div>
  )
}

export function Sort({
  options,
  value,
  onChange,
}: {
  options: string[]
  value: string
  onChange: (value: string) => void
}) {
  return (
    <div className="relative w-fit shrink-0">
      <select
        aria-label="Sort complaints"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        className="appearance-none rounded-lg border bg-card py-2 pr-7 pl-3 text-xs font-medium text-secondary"
      >
        {options.map((o) => (
          <option key={o}>{o}</option>
        ))}
      </select>
      <ChevronDown
        size={15}
        className="pointer-events-none absolute top-1/2 right-2 -translate-y-1/2"
      />
    </div>
  )
}

export function More({ onClick }: { onClick: () => void }) {
  return (
    <div className="py-3 text-center">
      <button className={pill} onClick={onClick}>
        Show more <ChevronDown size={15} />
      </button>
    </div>
  )
}
export function Notice({
  children,
  retry,
}: {
  children: React.ReactNode
  retry?: () => void
}) {
  return (
    <div
      role="status"
      className="p-6 text-center text-sm text-muted-foreground"
    >
      {children}{' '}
      {retry && (
        <button className="font-semibold underline" onClick={retry}>
          Retry
        </button>
      )}
    </div>
  )
}
