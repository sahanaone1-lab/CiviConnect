import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/utils/cn'
import type { IssuePriority } from '@/types/issue'

const PRIORITY_CONFIG: Record<
  IssuePriority,
  { label: string; className: string; icon: typeof AlertCircle }
> = {
  critical: {
    label: 'Critical',
    className: 'border-border bg-muted text-foreground',
    icon: AlertCircle,
  },
  high: {
    label: 'High',
    className: 'border-border bg-muted text-foreground',
    icon: AlertTriangle,
  },
  medium: {
    label: 'Medium',
    className: 'border-border bg-muted text-foreground',
    icon: Info,
  },
  low: {
    label: 'Low',
    className: 'border-border bg-muted text-foreground',
    icon: CheckCircle2,
  },
}

interface PriorityBadgeProps {
  priority: IssuePriority
  className?: string
}

export function PriorityBadge({ priority, className }: PriorityBadgeProps) {
  const { label, className: tone, icon: Icon } = PRIORITY_CONFIG[priority]

  return (
    <span
      className={cn(
        'inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold leading-none',
        tone,
        className,
      )}
    >
      <Icon className="h-3 w-3 shrink-0" aria-hidden="true" />
      {label}
    </span>
  )
}
