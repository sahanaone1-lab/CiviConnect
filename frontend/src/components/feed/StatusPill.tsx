import { cn } from '@/utils/cn'
import type { IssueStatus } from '@/types/issue'

const STATUS_CONFIG: Record<
  IssueStatus,
  { label: string; dot: string; badge: string }
> = {
  reported: {
    label: 'Submitted',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  classified: {
    label: 'AI classified',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  forwarded: {
    label: 'Forwarded',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  awaiting: {
    label: 'Awaiting citizen confirmation',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  reopened: {
    label: 'Reopened',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  verified: {
    label: 'Viewed',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  in_progress: {
    label: 'In Progress',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
  },
  resolved: {
    label: 'Resolved',
    dot: 'bg-primary',
    badge: 'bg-muted text-foreground',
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
      <span
        className={cn('h-1.5 w-1.5 rounded-full', dot)}
        aria-hidden="true"
      />
      {label}
    </span>
  )
}
