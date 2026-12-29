import { cn } from '@/utils/cn'
import type { IssueStatus } from '@/types/issue'

const STATUS_CONFIG: Record<
  IssueStatus,
  { label: string; dot: string; badge: string }
> = {
  reported: {
    label: 'Reported',
    dot: 'bg-slate-500',
    badge: 'bg-slate-100 text-slate-700',
  },
  verified: {
    label: 'Verified',
    dot: 'bg-indigo-600',
    badge: 'bg-indigo-50 text-indigo-700',
  },
  in_progress: {
    label: 'In Progress',
    dot: 'bg-teal-600',
    badge: 'bg-teal-50 text-teal-800',
  },
  resolved: {
    label: 'Resolved',
    dot: 'bg-emerald-600',
    badge: 'bg-emerald-50 text-emerald-700',
  },
}

interface StatusPillProps {
  status: IssueStatus
  className?: string
}

export function StatusPill({ status, className }: StatusPillProps) {
  const { label, dot, badge } = STATUS_CONFIG[status]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-[11px] font-semibold leading-none',
        badge,
        className,
      )}
    >
      <span className={cn('h-1.5 w-1.5 rounded-full', dot)} aria-hidden="true" />
      {label}
    </span>
  )
}
