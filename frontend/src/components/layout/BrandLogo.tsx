import { Landmark } from 'lucide-react'
import { Link } from 'react-router-dom'
import { cn } from '@/utils/cn'

interface BrandLogoProps {
  to?: string
  showSubtitle?: boolean
  iconOnly?: boolean
  className?: string
  onClick?: () => void
}

export function BrandLogo({
  to = '/',
  showSubtitle = true,
  iconOnly = false,
  className,
  onClick,
}: BrandLogoProps) {
  return (
    <Link
      to={to}
      onClick={onClick}
      aria-label={iconOnly ? 'CivicConnect Home' : undefined}
      className={cn(
        'inline-flex items-center gap-2.5 rounded-xl focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
        className,
      )}
    >
      <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary via-blue-800 to-teal-600 text-white shadow-sm">
        <Landmark className="h-[18px] w-[18px]" aria-hidden="true" />
      </div>
      {!iconOnly && (
        <div className="flex min-w-0 flex-col leading-none">
          <span className="text-[17px] font-bold tracking-tight text-slate-900">
            Civic<span className="text-teal-600">Connect</span>
          </span>
          {showSubtitle && (
            <span className="mt-1 text-[10px] font-medium uppercase tracking-[0.08em] text-muted-foreground">
              Smart Civic Platform
            </span>
          )}
        </div>
      )}
    </Link>
  )
}
