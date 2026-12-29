import { Hand } from 'lucide-react'
import { cn } from '@/utils/cn'

interface AffectedButtonProps {
  count: number
  isAffected: boolean
  onToggle: () => void
  compact?: boolean
  className?: string
}

/**
 * CivicConnect's signature community-support interaction.
 * Replaces generic social "Like" buttons with an explicit civic impact signal.
 */
export function AffectedButton({
  count,
  isAffected,
  onToggle,
  compact = false,
  className,
}: AffectedButtonProps) {
  return (
    <button
      type="button"
      onClick={onToggle}
      aria-pressed={isAffected}
      className={cn(
        'group inline-flex shrink-0 cursor-pointer items-center gap-1.5 sm:gap-2 rounded-full border px-2.5 sm:px-3 py-1.5 text-[11.5px] sm:text-xs font-semibold transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-1 active:scale-[0.97]',
        isAffected
          ? 'border-teal-600 bg-teal-600 text-white shadow-sm hover:bg-teal-700'
          : 'border-teal-200 bg-teal-50/75 text-teal-800 hover:border-teal-400 hover:bg-teal-100/80',
        compact && 'px-2.5 py-1 text-[11px]',
        className,
      )}
    >
      <Hand
        className={cn(
          'h-3.5 w-3.5 shrink-0 transition-transform duration-150 group-hover:-rotate-12',
          isAffected ? 'fill-white/25 text-white' : 'text-teal-700',
        )}
        aria-hidden="true"
      />
      <span className="whitespace-nowrap">
        {isAffected ? 'You are affected' : "I'm affected too"}
      </span>
      <span
        className={cn(
          'inline-flex min-w-[22px] items-center justify-center rounded-full px-1.5 py-0.5 text-[11px] font-bold tabular-nums leading-none',
          isAffected
            ? 'bg-white/20 text-white'
            : 'bg-white text-teal-800 shadow-[0_1px_1px_rgba(15,23,42,0.06)]',
        )}
      >
        {count}
      </span>
    </button>
  )
}
