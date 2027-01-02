import { useCivicFeed } from '@/hooks/useCivicFeed'
import { useState } from 'react'
import { Hand } from 'lucide-react'
import { cn } from '@/utils/cn'

interface AffectedButtonProps {
  count: number
  isAffected: boolean
  onToggle: (affected: boolean) => Promise<boolean>
  compact?: boolean
  className?: string
}

/**
 * Society Snap's signature community-support interaction.
 */
export function AffectedButton({
  count: savedCount = 0,
  isAffected: saved = false,
  onToggle,
  compact = false,
  className,
}: AffectedButtonProps) {
  const { staff } = useCivicFeed()
  const [pending, setPending] = useState<boolean | null>(null)
  const isAffected = pending ?? saved
  const count = Math.max(0, savedCount + (isAffected ? 1 : 0) - (saved ? 1 : 0))
  async function toggle() {
    if (pending !== null) return
    setPending(!saved)
    try {
      await onToggle(!saved)
    } finally {
      setPending(null)
    }
  }
  if (staff)
    return (
      <span className="inline-flex items-center gap-1.5 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold">
        <Hand size={14} aria-hidden="true" />
        {count} affected
      </span>
    )
  return (
    <button
      type="button"
      onClick={toggle}
      disabled={pending !== null}
      aria-busy={pending !== null}
      aria-label={'Affected by this issue (' + count + ')'}
      aria-pressed={isAffected}
      className={cn(
        'group inline-flex shrink-0 cursor-pointer items-center gap-1.5 sm:gap-2 rounded-full border px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 active:scale-[0.97]',
        isAffected
          ? 'border-primary bg-primary text-white shadow-sm hover:bg-secondary'
          : 'border-border bg-muted/75 text-foreground hover:border-primary hover:bg-muted/80',
        compact && 'px-2.5 py-1 text-[11px]',
        className,
      )}
    >
      <Hand
        className={cn(
          'h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover:-rotate-12',
          isAffected ? 'fill-white/25 text-white' : 'text-foreground',
        )}
        aria-hidden="true"
      />
      <span className="hidden sm:block whitespace-nowrap">
        {isAffected ? 'You are affected' : "I'm affected too"}
      </span>
      <span className="sm:hidden">Affected</span>
      <span
        className={cn(
          'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
          isAffected
            ? 'bg-white/20 text-white'
            : 'bg-white text-foreground shadow-[0_1px_1px_rgba(15,23,42,0.06)]',
        )}
      >
        {count}
      </span>
    </button>
  )
}
