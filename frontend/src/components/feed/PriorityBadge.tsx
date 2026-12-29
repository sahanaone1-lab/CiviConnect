import { AlertCircle, AlertTriangle, CheckCircle2, Info } from 'lucide-react'
import { cn } from '@/utils/cn'
import type { IssuePriority } from '@/types/issue'

const PRIORITY_CONFIG: Record<
  IssuePriority,
  { label: string; className: string; icon: typeof AlertCircle }
> = {
  critical: {
    label: 'Critical',
    className: 'border-red-200 bg-red-50 text-red-700',
    icon: AlertCircle,
  },
  high: {
    label: 'High',
    className: 'border-orange-200 bg-orange-50 text-orange-700',
    icon: AlertTriangle,
  },
  medium: {
    label: 'Medium',
    className: 'border-amber-200 bg-amber-50 text-amber-800',
    icon: Info,
  },
  low: {
    label: 'Low',
    className: 'border-emerald-200 bg-emerald-50 text-emerald-700',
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
